import crypto from 'crypto';
import fs from 'fs/promises';
import path from 'path';
import bcrypt from 'bcrypt';
import dotenv from 'dotenv';
import { fileURLToPath } from 'url';
import pool from '../db.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ENV_SUPA_PATH = path.resolve(__dirname, '..', '.env.supabase');
const UPLOADS_DIR = path.resolve(__dirname, '..', 'uploads');

dotenv.config({ path: ENV_SUPA_PATH, quiet: true });

const SUPABASE_URL = (process.env.SUPABASE_URL || '').trim().replace(/\/+$/, '');
const SERVICE_KEY = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
const BUCKET = 'vault_files';

if (!SUPABASE_URL || !SERVICE_KEY) {
    console.error('Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in server/.env.supabase');
    process.exit(1);
}

const isApply = process.argv.includes('--apply');
const fallbackArg = process.argv.find((a) => a.startsWith('--fallback-email='));
const FALLBACK_EMAIL = fallbackArg ? fallbackArg.split('=')[1].trim().toLowerCase() : null;

function supaHeaders(extra = {}) {
    return {
        apikey: SERVICE_KEY,
        Authorization: `Bearer ${SERVICE_KEY}`,
        ...extra,
    };
}

async function fetchJson(url, options = {}) {
    const res = await fetch(url, {
        ...options,
        headers: supaHeaders(options.headers || {}),
    });
    if (!res.ok) {
        const text = await res.text().catch(() => '');
        throw new Error(`Supabase request failed (${res.status}) for ${url}: ${text.slice(0, 300)}`);
    }
    return await res.json();
}

async function fetchAllAuthUsers() {
    const all = [];
    let page = 1;
    const perPage = 100;
    while (true) {
        const data = await fetchJson(
            `${SUPABASE_URL}/auth/v1/admin/users?page=${page}&per_page=${perPage}`
        );
        const batch = data?.users || [];
        all.push(...batch);
        if (batch.length < perPage) break;
        page += 1;
    }
    return all;
}

async function fetchAllTableRows(table) {
    const all = [];
    const pageSize = 1000;
    let start = 0;
    while (true) {
        const end = start + pageSize - 1;
        const batch = await fetchJson(
            `${SUPABASE_URL}/rest/v1/${table}?select=*&order=created_at.asc`,
            { headers: { Range: `${start}-${end}` } }
        );
        all.push(...batch);
        if (batch.length < pageSize) break;
        start += pageSize;
    }
    return all;
}

async function listAllStorageObjects(prefix = '') {
    const files = [];
    const limit = 100;
    let offset = 0;

    while (true) {
        const entries = await fetchJson(`${SUPABASE_URL}/storage/v1/object/list/${BUCKET}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                prefix,
                limit,
                offset,
                sortBy: { column: 'name', order: 'asc' },
            }),
        });

        for (const entry of entries) {
            const fullPath = prefix ? `${prefix}/${entry.name}` : entry.name;
            if (entry.id === null) {
                const nested = await listAllStorageObjects(fullPath);
                files.push(...nested);
            } else {
                files.push({
                    path: fullPath,
                    size: entry.metadata?.size ?? null,
                });
            }
        }

        if (entries.length < limit) break;
        offset += limit;
    }
    return files;
}

function norm(str) {
    return (str || '').trim().toLowerCase();
}

function sanitizeFilename(originalName) {
    const base = path.basename(originalName || 'file');
    const cleaned = base.replace(/[^a-zA-Z0-9._-]/g, '_').replace(/^\.+/, '');
    return cleaned || 'file';
}

function matchUploader(uploaderRaw, authUsers, profilesByEmail, fallbackUser) {
    const key = norm(uploaderRaw);
    if (!key) {
        if (fallbackUser) {
            return { status: 'MATCHED', via: 'approved fallback', user: fallbackUser };
        }
        return { status: 'UNMATCHED', reason: 'Empty uploader string', user: null };
    }

    const byProfileName = authUsers.filter((u) => {
        const prof = profilesByEmail.get(norm(u.email));
        return prof && norm(prof.name) === key;
    });
    if (byProfileName.length === 1) {
        return { status: 'MATCHED', via: 'profiles.name', user: byProfileName[0] };
    }
    if (byProfileName.length > 1) {
        return { status: 'NEEDS_CONFIRMATION', reason: 'Ambiguous profiles.name', user: null };
    }

    const byUsername = authUsers.filter((u) => norm(u.user_metadata?.username) === key);
    if (byUsername.length === 1) {
        return { status: 'MATCHED', via: 'users.username', user: byUsername[0] };
    }
    if (byUsername.length > 1) {
        return { status: 'NEEDS_CONFIRMATION', reason: 'Ambiguous username', user: null };
    }

    const byEmail = authUsers.filter((u) => norm(u.email) === key);
    if (byEmail.length === 1) {
        return { status: 'MATCHED', via: 'users.email', user: byEmail[0] };
    }

    const byPrefix = authUsers.filter((u) => norm((u.email || '').split('@')[0]) === key);
    if (byPrefix.length > 0) {
        return { status: 'NEEDS_CONFIRMATION', reason: 'Email-prefix match only', user: null };
    }

    return { status: 'UNMATCHED', reason: 'No matching user or profile', user: null };
}

async function downloadStorageObject(storagePath) {
    const encodedPath = storagePath.split('/').map(encodeURIComponent).join('/');
    const url = `${SUPABASE_URL}/storage/v1/object/${BUCKET}/${encodedPath}`;
    const res = await fetch(url, { headers: supaHeaders() });
    if (!res.ok) {
        throw new Error(`Failed to download ${storagePath} (${res.status})`);
    }
    return Buffer.from(await res.arrayBuffer());
}

async function run() {
    console.log(`Mode: ${isApply ? 'APPLY (read-only on Supabase, writing to MySQL + server/uploads)' : 'DRY RUN'}\n`);

    const [authUsers, profiles, dbFiles, storageObjects, [localUsers], [localFiles]] = await Promise.all([
        fetchAllAuthUsers(),
        fetchAllTableRows('profiles'),
        fetchAllTableRows('files'),
        listAllStorageObjects(''),
        pool.execute('SELECT id, email, username FROM users'),
        pool.execute('SELECT id FROM files'),
    ]);

    const authByEmail = new Map(authUsers.map((u) => [norm(u.email), u]));
    const profilesByEmail = new Map(profiles.map((p) => [norm(p.email), p]));
    const existingFileIds = new Set(localFiles.map((f) => f.id));
    const storagePaths = new Set(storageObjects.map((o) => o.path));
    const fallbackUser = FALLBACK_EMAIL ? authByEmail.get(FALLBACK_EMAIL) || null : null;

    if (FALLBACK_EMAIL && !fallbackUser) {
        throw new Error(`Fallback email "${FALLBACK_EMAIL}" was not found in Supabase auth.users.`);
    }

    const matchedFiles = [];
    const unresolvedFiles = [];

    for (const f of dbFiles) {
        const m = matchUploader(f.uploader, authUsers, profilesByEmail, fallbackUser);
        if (m.status === 'MATCHED') {
            matchedFiles.push({ file: f, ...m });
        } else {
            unresolvedFiles.push({ file: f, ...m });
        }
    }

    console.log(`Supabase counts: users=${authUsers.length}, profiles=${profiles.length}, files=${dbFiles.length}, storage=${storageObjects.length}`);
    console.log(`Matched files: ${matchedFiles.length}, Unresolved: ${unresolvedFiles.length}\n`);

    if (!isApply) {
        for (const m of matchedFiles) {
            console.log(`  [MATCHED] "${m.file.name}" (${m.file.id}) -> ${m.user.email} (${m.via})`);
        }
        for (const u of unresolvedFiles) {
            console.log(`  [${u.status}] "${u.file.name}" (${u.file.id}) -> ${u.reason}`);
        }
        return;
    }

    if (unresolvedFiles.length > 0) {
        throw new Error(`Refusing to apply: ${unresolvedFiles.length} file(s) are still unresolved.`);
    }

    await fs.mkdir(UPLOADS_DIR, { recursive: true });

    let usersInserted = 0;
    let usersSkipped = 0;
    let profilesInserted = 0;
    let profilesSkipped = 0;
    let filesInserted = 0;
    let filesSkipped = 0;
    const writtenDiskPaths = [];

    // Resolve email -> final local MySQL user_id (never overwriting existing local accounts)
    const emailToUserId = new Map();
    for (const lu of localUsers) {
        emailToUserId.set(norm(lu.email), lu.id);
    }

    const conn = await pool.getConnection();
    try {
        await conn.beginTransaction();

        // 1. Insert missing users
        for (const u of authUsers) {
            const emailNorm = norm(u.email);
            if (emailToUserId.has(emailNorm)) {
                usersSkipped += 1;
                continue;
            }
            const username = (u.user_metadata?.username || emailNorm.split('@')[0] || 'student').slice(0, 100);
            const lockedHash = await bcrypt.hash(crypto.randomBytes(32).toString('hex'), 10);
            const createdAt = u.created_at ? new Date(u.created_at) : new Date();

            const [result] = await conn.execute(
                `INSERT IGNORE INTO users (id, email, username, password_hash, created_at)
                 VALUES (?, ?, ?, ?, ?)`,
                [u.id, emailNorm, username, lockedHash, createdAt]
            );
            emailToUserId.set(emailNorm, u.id);
            if (result.affectedRows > 0) usersInserted += 1;
            else usersSkipped += 1;
        }

        // 2. Insert missing profiles
        for (const p of profiles) {
            const userId = emailToUserId.get(norm(p.email));
            if (!userId) continue;

            const createdAt = p.created_at ? new Date(p.created_at) : new Date();
            const [result] = await conn.execute(
                `INSERT IGNORE INTO profiles (id, user_id, name, branch, year, bio, created_at)
                 VALUES (?, ?, ?, ?, ?, ?, ?)`,
                [p.id, userId, p.name || 'Student', p.branch || null, p.year || null, p.bio || null, createdAt]
            );
            if (result.affectedRows > 0) profilesInserted += 1;
            else profilesSkipped += 1;
        }

        // 3. Download & insert missing files
        for (const { file: f, user } of matchedFiles) {
            if (existingFileIds.has(f.id)) {
                filesSkipped += 1;
                continue;
            }
            if (!storagePaths.has(f.storage_path)) {
                throw new Error(`Missing storage object in vault_files for ${f.id}: ${f.storage_path}`);
            }

            const buffer = await downloadStorageObject(f.storage_path);
            const safeName = sanitizeFilename(f.name);
            const localFilename = `${Date.now()}_${crypto.randomBytes(4).toString('hex')}_${safeName}`;
            const diskPath = path.join(UPLOADS_DIR, localFilename);

            await fs.writeFile(diskPath, buffer);
            writtenDiskPaths.push(diskPath);

            const ownerId = emailToUserId.get(norm(user.email));
            const createdAt = f.created_at ? new Date(f.created_at) : new Date();
            const ext = path.extname(safeName).replace('.', '').toUpperCase() || 'FILE';

            const [result] = await conn.execute(
                `INSERT IGNORE INTO files (id, user_id, location_id, name, size_bytes, storage_path, downloads, subject, file_type, created_at)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                [
                    f.id,
                    ownerId,
                    f.location_id,
                    f.name,
                    buffer.length,
                    localFilename,
                    Number(f.downloads) || 0,
                    f.subject || null,
                    f.file_type || ext,
                    createdAt,
                ]
            );
            if (result.affectedRows > 0) filesInserted += 1;
            else filesSkipped += 1;
        }

        await conn.commit();
        console.log('=== IMPORT COMPLETE ===');
        console.log(`Users   : inserted=${usersInserted}, skipped=${usersSkipped}`);
        console.log(`Profiles: inserted=${profilesInserted}, skipped=${profilesSkipped}`);
        console.log(`Files   : inserted=${filesInserted}, skipped=${filesSkipped}`);
    } catch (err) {
        await conn.rollback().catch(() => {});
        for (const p of writtenDiskPaths) {
            await fs.unlink(p).catch(() => {});
        }
        throw err;
    } finally {
        conn.release();
    }
}

try {
    await run();
} finally {
    await pool.end();
}
