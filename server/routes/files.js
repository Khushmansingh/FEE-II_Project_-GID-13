import { Router } from 'express';
import crypto from 'crypto';
import path from 'path';
import multer from 'multer';
import {
    supaRest,
    supaStorageUpload,
    supaStorageDownload,
    supaStorageDelete,
    getModerationMap,
    saveModerationMap,
} from '../supabase.js';
import { requireAuth } from '../middleware/auth.js';

const MAX_FILE_SIZE_BYTES = 25 * 1024 * 1024; // 25 MB
const VALID_STATUSES = new Set(['pending', 'published', 'under_investigation', 'hidden']);
const VALID_LOCATIONS = new Set(['fee', 'opps', 'dbms', 'dis']);

const router = Router();

const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: MAX_FILE_SIZE_BYTES },
});

function sanitizeFilename(originalName) {
    const base = path.basename(originalName || 'file');
    const cleaned = base.replace(/[^a-zA-Z0-9._-]/g, '_').replace(/^\.+/, '');
    return cleaned || 'file';
}

function mergeFileWithMeta(row, modMap) {
    const meta = modMap[row.id] || {};
    return {
        ...row,
        user_id: meta.user_id || row.user_id || null,
        uploader: row.uploader || meta.uploader || 'Campus Student',
        status: meta.status || 'published',
        moderation_note: meta.moderation_note || null,
    };
}

/**
 * GET /api/files
 * Lists resources from Supabase. Admins see all; students see published + their own uploads.
 */
router.get('/', requireAuth, async (req, res, next) => {
    try {
        const [rows, modMap] = await Promise.all([
            supaRest('files?select=*&order=created_at.desc'),
            getModerationMap(),
        ]);

        const merged = (rows || []).map(r => mergeFileWithMeta(r, modMap));
        const statusFilter = (req.query?.status || '').trim();

        if (req.user.role === 'admin') {
            if (statusFilter && VALID_STATUSES.has(statusFilter)) {
                return res.json(merged.filter(f => f.status === statusFilter));
            }
            return res.json(merged);
        }

        return res.json(merged.filter(f => f.status === 'published' || f.user_id === req.user.id));
    } catch (err) {
        return next(err);
    }
});

/**
 * GET /api/files/:id
 * Fetches a single resource by ID from Supabase.
 */
router.get('/:id', requireAuth, async (req, res, next) => {
    try {
        const [rows, modMap] = await Promise.all([
            supaRest(`files?id=eq.${encodeURIComponent(req.params.id)}&select=*&limit=1`),
            getModerationMap(),
        ]);

        if (!rows || rows.length === 0) {
            return res.status(404).json({ error: 'Resource not found.' });
        }

        const file = mergeFileWithMeta(rows[0], modMap);
        if (req.user.role !== 'admin' && file.status !== 'published' && file.user_id !== req.user.id) {
            const msg = file.status === 'under_investigation'
                ? 'This resource is currently under investigation and is not visible.'
                : 'This resource is not currently available.';
            return res.status(403).json({ error: msg });
        }

        return res.json(file);
    } catch (err) {
        return next(err);
    }
});

/**
 * POST /api/files
 * Uploads file to Supabase Storage (vault_files) and inserts metadata into Supabase files table.
 */
router.post('/', requireAuth, upload.single('file'), async (req, res, next) => {
    if (!req.file) {
        return res.status(400).json({ error: 'Please select a file to upload.' });
    }

    const locationId = (req.body?.location_id || '').trim();
    const subject = (req.body?.subject || '').trim() || null;

    if (!locationId || !VALID_LOCATIONS.has(locationId)) {
        return res.status(400).json({ error: 'Valid course location is required.' });
    }

    const originalName = sanitizeFilename(req.file.originalname);
    const ext = path.extname(originalName).replace('.', '').toUpperCase() || 'FILE';
    const storagePath = `${locationId}/${Date.now()}_${crypto.randomBytes(4).toString('hex')}_${originalName}`;
    const initialStatus = req.user.role === 'admin' ? 'published' : 'pending';

    try {
        await supaStorageUpload(storagePath, req.file.buffer, req.file.mimetype || 'application/octet-stream');

        let inserted;
        try {
            const rows = await supaRest('files', {
                method: 'POST',
                headers: { Prefer: 'return=representation' },
                body: JSON.stringify({
                    name: originalName,
                    size_bytes: req.file.size,
                    location_id: locationId,
                    storage_path: storagePath,
                    downloads: 0,
                    subject,
                    uploader: req.user.username,
                    file_type: ext,
                }),
            });
            inserted = rows[0];
        } catch (dbErr) {
            await supaStorageDelete(storagePath).catch(() => {});
            throw dbErr;
        }

        const modMap = await getModerationMap();
        modMap[inserted.id] = {
            user_id: req.user.id,
            uploader: req.user.username,
            status: initialStatus,
            moderation_note: null,
        };
        await saveModerationMap(modMap);

        return res.status(201).json(mergeFileWithMeta(inserted, modMap));
    } catch (err) {
        return next(err);
    }
});

/**
 * PATCH /api/files/:id
 * Updates metadata and (for admins) visibility status/moderation_note.
 */
router.patch('/:id', requireAuth, async (req, res, next) => {
    try {
        const [rows, modMap] = await Promise.all([
            supaRest(`files?id=eq.${encodeURIComponent(req.params.id)}&select=*&limit=1`),
            getModerationMap(),
        ]);

        if (!rows || rows.length === 0) {
            return res.status(404).json({ error: 'Resource not found.' });
        }

        const current = mergeFileWithMeta(rows[0], modMap);
        const isAdmin = req.user.role === 'admin';
        const isOwner = current.user_id === req.user.id;
        if (!isOwner && !isAdmin) {
            return res.status(403).json({ error: 'You do not have permission to edit this resource.' });
        }

        const nextName = req.body?.name !== undefined ? String(req.body.name).trim() : current.name;
        const nextSubject = req.body?.subject !== undefined ? String(req.body.subject).trim() : current.subject;
        const nextLocation = req.body?.location_id !== undefined ? String(req.body.location_id).trim() : current.location_id;

        if (!nextName) {
            return res.status(400).json({ error: 'Title cannot be empty.' });
        }
        if (!VALID_LOCATIONS.has(nextLocation)) {
            return res.status(400).json({ error: 'Invalid course location.' });
        }

        let nextStatus = current.status;
        let nextNote = current.moderation_note;

        if (req.body?.status !== undefined) {
            if (!isAdmin) {
                return res.status(403).json({ error: 'Only admins can change resource visibility.' });
            }
            const candidateStatus = String(req.body.status).trim();
            if (!VALID_STATUSES.has(candidateStatus)) {
                return res.status(400).json({ error: 'Invalid visibility status.' });
            }
            nextStatus = candidateStatus;
        }

        if (req.body?.moderation_note !== undefined) {
            if (!isAdmin) {
                return res.status(403).json({ error: 'Only admins can set moderation notes.' });
            }
            nextNote = req.body.moderation_note ? String(req.body.moderation_note).trim() : null;
        }

        const updatedRows = await supaRest(`files?id=eq.${encodeURIComponent(req.params.id)}`, {
            method: 'PATCH',
            headers: { Prefer: 'return=representation' },
            body: JSON.stringify({
                name: nextName,
                subject: nextSubject || null,
                location_id: nextLocation,
            }),
        });

        modMap[req.params.id] = {
            ...(modMap[req.params.id] || {}),
            user_id: current.user_id,
            status: nextStatus,
            moderation_note: nextNote,
        };
        await saveModerationMap(modMap);

        return res.json(mergeFileWithMeta(updatedRows[0], modMap));
    } catch (err) {
        return next(err);
    }
});

/**
 * DELETE /api/files/:id
 * Deletes both the Supabase DB row and the object from Supabase Storage.
 */
router.delete('/:id', requireAuth, async (req, res, next) => {
    try {
        const [rows, modMap] = await Promise.all([
            supaRest(`files?id=eq.${encodeURIComponent(req.params.id)}&select=*&limit=1`),
            getModerationMap(),
        ]);

        if (!rows || rows.length === 0) {
            return res.status(404).json({ error: 'Resource not found.' });
        }

        const current = mergeFileWithMeta(rows[0], modMap);
        if (current.user_id !== req.user.id && req.user.role !== 'admin') {
            return res.status(403).json({ error: 'You do not have permission to delete this resource.' });
        }

        await supaRest(`files?id=eq.${encodeURIComponent(req.params.id)}`, {
            method: 'DELETE',
        });

        if (current.storage_path) {
            await supaStorageDelete(current.storage_path).catch(() => {});
        }

        if (modMap[req.params.id]) {
            delete modMap[req.params.id];
            await saveModerationMap(modMap).catch(() => {});
        }

        return res.json({ success: true });
    } catch (err) {
        return next(err);
    }
});

/**
 * GET /api/files/:id/download
 * Increments download count in Supabase and streams the file from Supabase Storage.
 */
router.get('/:id/download', requireAuth, async (req, res, next) => {
    try {
        const [rows, modMap] = await Promise.all([
            supaRest(`files?id=eq.${encodeURIComponent(req.params.id)}&select=*&limit=1`),
            getModerationMap(),
        ]);

        if (!rows || rows.length === 0) {
            return res.status(404).json({ error: 'Resource not found.' });
        }

        const file = mergeFileWithMeta(rows[0], modMap);
        if (req.user.role !== 'admin' && file.status !== 'published' && file.user_id !== req.user.id) {
            return res.status(403).json({ error: 'This resource is not available for download.' });
        }

        const storageRes = await supaStorageDownload(file.storage_path);
        const arrayBuf = await storageRes.arrayBuffer();
        const buffer = Buffer.from(arrayBuf);

        await supaRest(`files?id=eq.${encodeURIComponent(file.id)}`, {
            method: 'PATCH',
            body: JSON.stringify({ downloads: (Number(file.downloads) || 0) + 1 }),
        }).catch(() => {});

        const downloadName = sanitizeFilename(file.name);
        res.setHeader('Content-Disposition', `attachment; filename="${downloadName}"`);
        res.setHeader('Content-Type', storageRes.headers.get('content-type') || 'application/octet-stream');
        return res.send(buffer);
    } catch (err) {
        if (err.status === 404 || err.status === 400) {
            return res.status(404).json({ error: 'Uploaded file is missing from Supabase storage.' });
        }
        return next(err);
    }
});

export default router;
