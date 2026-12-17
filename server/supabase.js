import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.resolve(__dirname, '.env'), quiet: true });
dotenv.config({ path: path.resolve(__dirname, '.env.supabase'), quiet: true });
dotenv.config({ path: path.resolve(__dirname, '..', '.env'), quiet: true });

export const SUPABASE_URL = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '')
    .trim()
    .replace(/\/+$/, '');
export const SUPABASE_SERVICE_ROLE_KEY = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
export const SUPABASE_ANON_KEY = (
    process.env.VITE_SUPABASE_ANON_KEY ||
    process.env.SUPABASE_ANON_KEY ||
    SUPABASE_SERVICE_ROLE_KEY
).trim();
export const SUPABASE_BUCKET = 'vault_files';
const MODERATION_META_PATH = '_system/file_moderation.json';

if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
    throw new Error('Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in server/.env.supabase');
}

function serviceHeaders(extra = {}) {
    return {
        apikey: SUPABASE_SERVICE_ROLE_KEY,
        Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`,
        ...extra,
    };
}

async function parseResponse(res) {
    const text = await res.text();
    let data = null;
    if (text) {
        try {
            data = JSON.parse(text);
        } catch {
            data = text;
        }
    }
    if (!res.ok) {
        const msg =
            (data && typeof data === 'object' && (data.msg || data.message || data.error_description || data.error)) ||
            `Supabase error (${res.status})`;
        const err = new Error(msg);
        err.status = res.status;
        err.payload = data;
        throw err;
    }
    return data;
}

export async function supaRest(pathWithQuery, options = {}) {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/${pathWithQuery.replace(/^\/+/, '')}`, {
        ...options,
        headers: serviceHeaders({
            'Content-Type': 'application/json',
            ...(options.headers || {}),
        }),
    });
    return parseResponse(res);
}

export async function supaAuthAdmin(pathWithQuery, options = {}) {
    const res = await fetch(`${SUPABASE_URL}/auth/v1/admin/${pathWithQuery.replace(/^\/+/, '')}`, {
        ...options,
        headers: serviceHeaders({
            'Content-Type': 'application/json',
            ...(options.headers || {}),
        }),
    });
    return parseResponse(res);
}

export async function supaAuthPublic(pathWithQuery, options = {}) {
    const res = await fetch(`${SUPABASE_URL}/auth/v1/${pathWithQuery.replace(/^\/+/, '')}`, {
        ...options,
        headers: {
            apikey: SUPABASE_ANON_KEY,
            'Content-Type': 'application/json',
            ...(options.headers || {}),
        },
    });
    return parseResponse(res);
}

function encodeStoragePath(storagePath) {
    return storagePath
        .split('/')
        .filter(Boolean)
        .map(encodeURIComponent)
        .join('/');
}

export async function supaStorageUpload(storagePath, buffer, contentType = 'application/octet-stream') {
    const encoded = encodeStoragePath(storagePath);
    const res = await fetch(`${SUPABASE_URL}/storage/v1/object/${SUPABASE_BUCKET}/${encoded}`, {
        method: 'POST',
        headers: serviceHeaders({
            'Content-Type': contentType,
            'x-upsert': 'true',
        }),
        body: buffer,
    });
    return parseResponse(res);
}

export async function supaStorageDownload(storagePath) {
    const encoded = encodeStoragePath(storagePath);
    const res = await fetch(`${SUPABASE_URL}/storage/v1/object/${SUPABASE_BUCKET}/${encoded}`, {
        headers: serviceHeaders(),
    });
    if (!res.ok) {
        const text = await res.text().catch(() => '');
        const err = new Error(text || `Storage download failed (${res.status})`);
        err.status = res.status;
        throw err;
    }
    return res;
}

export async function supaStorageDelete(storagePath) {
    const encoded = encodeStoragePath(storagePath);
    const res = await fetch(`${SUPABASE_URL}/storage/v1/object/${SUPABASE_BUCKET}/${encoded}`, {
        method: 'DELETE',
        headers: serviceHeaders(),
    });
    if (res.status === 404) return { deleted: false };
    return parseResponse(res);
}

export async function getModerationMap() {
    try {
        const res = await supaStorageDownload(MODERATION_META_PATH);
        const text = await res.text();
        return text ? JSON.parse(text) : {};
    } catch {
        return {};
    }
}

export async function saveModerationMap(map) {
    const body = Buffer.from(JSON.stringify(map, null, 2), 'utf8');
    await supaStorageUpload(MODERATION_META_PATH, body, 'application/json');
}
