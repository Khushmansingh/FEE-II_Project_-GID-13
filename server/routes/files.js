import { Router } from 'express';
import crypto from 'crypto';
import fs from 'fs/promises';
import path from 'path';
import multer from 'multer';
import { fileURLToPath } from 'url';
import pool from '../db.js';
import { requireAuth } from '../middleware/auth.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const UPLOADS_DIR = path.resolve(__dirname, '..', 'uploads');
const MAX_FILE_SIZE_BYTES = 25 * 1024 * 1024; // 25 MB

const router = Router();

/**
 * Strip directory parts and replace unsafe filename characters.
 */
function sanitizeFilename(originalName) {
    const base = path.basename(originalName || 'file');
    const cleaned = base.replace(/[^a-zA-Z0-9._-]/g, '_').replace(/^\.+/, '');
    return cleaned || 'file';
}

/**
 * Resolve a stored filename inside UPLOADS_DIR and block path traversal.
 */
function resolveSafeUploadPath(storagePath) {
    if (!storagePath || typeof storagePath !== 'string') {
        throw new Error('Invalid storage path.');
    }
    const baseName = path.basename(storagePath);
    if (baseName !== storagePath || baseName.includes('..')) {
        throw new Error('Path traversal blocked.');
    }
    const resolved = path.resolve(UPLOADS_DIR, baseName);
    if (!resolved.startsWith(UPLOADS_DIR + path.sep)) {
        throw new Error('Path traversal blocked.');
    }
    return resolved;
}

async function removeDiskFile(filePath) {
    if (!filePath) return;
    try {
        await fs.unlink(filePath);
    } catch (err) {
        if (err.code !== 'ENOENT') {
            console.error('Failed to remove file from disk:', err.message);
        }
    }
}

const storage = multer.diskStorage({
    destination: async (_req, _file, cb) => {
        try {
            await fs.mkdir(UPLOADS_DIR, { recursive: true });
            cb(null, UPLOADS_DIR);
        } catch (err) {
            cb(err);
        }
    },
    filename: (_req, file, cb) => {
        const safeName = sanitizeFilename(file.originalname);
        const uniqueName = `${Date.now()}_${crypto.randomBytes(4).toString('hex')}_${safeName}`;
        cb(null, uniqueName);
    },
});

const upload = multer({
    storage,
    limits: { fileSize: MAX_FILE_SIZE_BYTES },
});

const FILE_SELECT_SQL = `
    SELECT f.id, f.user_id, f.location_id, f.name, f.size_bytes, f.storage_path,
           f.downloads, f.subject,
           COALESCE(p.name, u.username, 'Anonymous') AS uploader,
           f.file_type, f.created_at
    FROM files f
    JOIN users u ON u.id = f.user_id
    LEFT JOIN profiles p ON p.user_id = f.user_id
`;

/**
 * GET /api/files
 * Lists all uploaded resources ordered newest first.
 */
router.get('/', requireAuth, async (_req, res, next) => {
    try {
        const [rows] = await pool.execute(`${FILE_SELECT_SQL} ORDER BY f.created_at DESC`);
        return res.json(rows);
    } catch (err) {
        return next(err);
    }
});

/**
 * GET /api/files/:id
 * Fetches a single resource by ID.
 */
router.get('/:id', requireAuth, async (req, res, next) => {
    try {
        const [rows] = await pool.execute(`${FILE_SELECT_SQL} WHERE f.id = ? LIMIT 1`, [
            req.params.id,
        ]);
        if (rows.length === 0) {
            return res.status(404).json({ error: 'Resource not found.' });
        }
        return res.json(rows[0]);
    } catch (err) {
        return next(err);
    }
});

/**
 * POST /api/files
 * Uploads a file (max 25 MB) to server/uploads/ and saves metadata in MySQL.
 * Rolls back the saved file on disk if the database insert fails.
 */
router.post('/', requireAuth, upload.single('file'), async (req, res, next) => {
    if (!req.file) {
        return res.status(400).json({ error: 'Please select a file to upload.' });
    }

    const locationId = (req.body?.location_id || '').trim();
    const subject = (req.body?.subject || '').trim() || null;

    if (!locationId) {
        await removeDiskFile(req.file.path);
        return res.status(400).json({ error: 'Course location is required.' });
    }

    try {
        const [locRows] = await pool.execute(
            'SELECT id FROM locations WHERE id = ? LIMIT 1',
            [locationId]
        );
        if (locRows.length === 0) {
            await removeDiskFile(req.file.path);
            return res.status(400).json({ error: 'Invalid course location.' });
        }

        const fileId = crypto.randomUUID();
        const originalName = sanitizeFilename(req.file.originalname);
        const ext = path.extname(originalName).replace('.', '').toUpperCase() || 'FILE';
        const storagePath = path.basename(req.file.filename);

        await pool.execute(
            `INSERT INTO files (id, user_id, location_id, name, size_bytes, storage_path, downloads, subject, file_type)
             VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?)`,
            [
                fileId,
                req.user.id,
                locationId,
                originalName,
                req.file.size,
                storagePath,
                subject,
                ext,
            ]
        );

        const [rows] = await pool.execute(`${FILE_SELECT_SQL} WHERE f.id = ? LIMIT 1`, [fileId]);
        return res.status(201).json(rows[0]);
    } catch (err) {
        await removeDiskFile(req.file.path);
        return next(err);
    }
});

/**
 * PATCH /api/files/:id
 * Updates metadata (name, subject, location_id). Owner-only (checked via user_id).
 */
router.patch('/:id', requireAuth, async (req, res, next) => {
    try {
        const [existing] = await pool.execute(
            'SELECT id, user_id, name, subject, location_id FROM files WHERE id = ? LIMIT 1',
            [req.params.id]
        );

        if (existing.length === 0) {
            return res.status(404).json({ error: 'Resource not found.' });
        }
        if (existing[0].user_id !== req.user.id) {
            return res.status(403).json({ error: 'You do not have permission to edit this resource.' });
        }

        const current = existing[0];
        const nextName = req.body?.name !== undefined ? String(req.body.name).trim() : current.name;
        const nextSubject = req.body?.subject !== undefined ? String(req.body.subject).trim() : current.subject;
        const nextLocation = req.body?.location_id !== undefined ? String(req.body.location_id).trim() : current.location_id;

        if (!nextName) {
            return res.status(400).json({ error: 'Title cannot be empty.' });
        }

        const [locRows] = await pool.execute(
            'SELECT id FROM locations WHERE id = ? LIMIT 1',
            [nextLocation]
        );
        if (locRows.length === 0) {
            return res.status(400).json({ error: 'Invalid course location.' });
        }

        await pool.execute(
            'UPDATE files SET name = ?, subject = ?, location_id = ? WHERE id = ? AND user_id = ?',
            [nextName, nextSubject || null, nextLocation, req.params.id, req.user.id]
        );

        const [rows] = await pool.execute(`${FILE_SELECT_SQL} WHERE f.id = ? LIMIT 1`, [
            req.params.id,
        ]);
        return res.json(rows[0]);
    } catch (err) {
        return next(err);
    }
});

/**
 * DELETE /api/files/:id
 * Deletes both the database row and the file on disk. Owner-only (checked via user_id).
 */
router.delete('/:id', requireAuth, async (req, res, next) => {
    try {
        const [existing] = await pool.execute(
            'SELECT id, user_id, storage_path FROM files WHERE id = ? LIMIT 1',
            [req.params.id]
        );

        if (existing.length === 0) {
            return res.status(404).json({ error: 'Resource not found.' });
        }
        if (existing[0].user_id !== req.user.id) {
            return res.status(403).json({ error: 'You do not have permission to delete this resource.' });
        }

        await pool.execute('DELETE FROM files WHERE id = ? AND user_id = ?', [
            req.params.id,
            req.user.id,
        ]);

        try {
            const safePath = resolveSafeUploadPath(existing[0].storage_path);
            await removeDiskFile(safePath);
        } catch (pathErr) {
            console.warn('Skipped deleting invalid storage_path:', pathErr.message);
        }

        return res.json({ success: true });
    } catch (err) {
        return next(err);
    }
});

/**
 * GET /api/files/:id/download
 * Atomically increments download counter and streams the file to the browser.
 */
router.get('/:id/download', requireAuth, async (req, res, next) => {
    try {
        const [rows] = await pool.execute(
            'SELECT id, name, storage_path, downloads FROM files WHERE id = ? LIMIT 1',
            [req.params.id]
        );

        if (rows.length === 0) {
            return res.status(404).json({ error: 'Resource not found.' });
        }

        const file = rows[0];
        let safePath;
        try {
            safePath = resolveSafeUploadPath(file.storage_path);
        } catch {
            return res.status(400).json({ error: 'Invalid file path.' });
        }

        try {
            await fs.access(safePath);
        } catch {
            return res.status(404).json({ error: 'Uploaded file is missing from server storage.' });
        }

        await pool.execute('UPDATE files SET downloads = downloads + 1 WHERE id = ?', [file.id]);

        const downloadName = sanitizeFilename(file.name);
        return res.download(safePath, downloadName);
    } catch (err) {
        return next(err);
    }
});

export default router;
