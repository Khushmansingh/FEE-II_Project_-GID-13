import { spawn } from 'child_process';
import assert from 'assert';
import path from 'path';
import fs from 'fs/promises';
import { fileURLToPath } from 'url';
import pool from '../db.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PROJECT_DIR = path.resolve(__dirname, '..', '..');
const BASE = 'http://localhost:4000';

let serverLogs = '';
const serverProc = spawn('node', ['server/server.js'], {
    cwd: PROJECT_DIR,
    stdio: ['ignore', 'pipe', 'pipe'],
});

serverProc.stdout.on('data', (d) => { serverLogs += d.toString(); });
serverProc.stderr.on('data', (d) => { serverLogs += d.toString(); });

async function waitForHealth() {
    for (let i = 0; i < 30; i++) {
        try {
            const res = await fetch(`${BASE}/api/health`);
            if (res.ok) return await res.json();
        } catch {
            // wait
        }
        await new Promise((r) => setTimeout(r, 300));
    }
    throw new Error('Server did not become healthy in time. Logs:\n' + serverLogs);
}

async function api(method, urlPath, { token, body, formData } = {}) {
    const headers = {};
    if (token) headers.Authorization = `Bearer ${token}`;
    if (body && !formData) headers['Content-Type'] = 'application/json';

    const res = await fetch(`${BASE}${urlPath}`, {
        method,
        headers,
        body: formData || (body ? JSON.stringify(body) : undefined),
    });
    const contentType = res.headers.get('content-type') || '';
    const data = contentType.includes('application/json') ? await res.json() : await res.text();
    return { status: res.status, data };
}

function record(name, status, detail = '') {
    console.log(`[PASS] ${name} (${status}) ${detail}`);
}

const ts = Date.now();
const emailA = `usera_${ts}@test.edu`;
const emailB = `userb_${ts}@test.edu`;
const emailAdmin = `admin_${ts}@test.edu`;

try {
    const health = await waitForHealth();
    assert.strictEqual(health.status, 'ok');
    record('GET /api/health', 200, JSON.stringify(health));

    const signupA = await api('POST', '/api/auth/signup', {
        body: { email: emailA, password: 'Password123!', username: 'alice_test' },
    });
    assert.strictEqual(signupA.status, 201);
    const tokenA = signupA.data.token;
    record('POST /api/auth/signup (User A)', signupA.status);

    const signupB = await api('POST', '/api/auth/signup', {
        body: { email: emailB, password: 'Password123!', username: 'bob_test' },
    });
    assert.strictEqual(signupB.status, 201);
    const tokenB = signupB.data.token;
    const userBId = signupB.data.user.id;
    record('POST /api/auth/signup (User B)', signupB.status);

    const signupAdmin = await api('POST', '/api/auth/signup', {
        body: { email: emailAdmin, password: 'Password123!', username: 'admin_test' },
    });
    assert.strictEqual(signupAdmin.status, 201);
    await pool.execute("UPDATE users SET role = 'admin' WHERE email = ?", [emailAdmin]);
    const signinAdmin = await api('POST', '/api/auth/signin', {
        body: { email: emailAdmin, password: 'Password123!' },
    });
    assert.strictEqual(signinAdmin.status, 200);
    assert.strictEqual(signinAdmin.data.user.role, 'admin');
    const tokenAdmin = signinAdmin.data.token;
    record('Admin user setup', 200);

    const signinA = await api('POST', '/api/auth/signin', {
        body: { email: emailA, password: 'Password123!' },
    });
    assert.strictEqual(signinA.status, 200);
    record('POST /api/auth/signin', signinA.status);

    const me = await api('GET', '/api/auth/me', { token: tokenA });
    assert.strictEqual(me.status, 200);
    assert.strictEqual(me.data.user.email, emailA);
    record('GET /api/auth/me', me.status);

    const getProf = await api('GET', '/api/profile', { token: tokenA });
    assert.strictEqual(getProf.status, 200);
    record('GET /api/profile', getProf.status);

    const putProf = await api('PUT', '/api/profile', {
        token: tokenA,
        body: { name: 'Alice Sharma', branch: 'CSE', year: '3rd Year', bio: 'Testing bio' },
    });
    assert.strictEqual(putProf.status, 200);
    assert.strictEqual(putProf.data.profile.name, 'Alice Sharma');
    record('PUT /api/profile', putProf.status);

    const fd = new FormData();
    fd.append('file', new Blob(['Hello Campus Vault MySQL!'], { type: 'text/plain' }), 'test_notes.txt');
    fd.append('location_id', 'dbms');
    fd.append('subject', 'Normalization');

    const uploadRes = await api('POST', '/api/files', { token: tokenA, formData: fd });
    assert.strictEqual(uploadRes.status, 201);
    assert.strictEqual(uploadRes.data.uploader, 'Alice Sharma');
    assert.strictEqual(uploadRes.data.status, 'pending');
    const fileId = uploadRes.data.id;
    const storagePath = uploadRes.data.storage_path;
    record('POST /api/files (student upload defaults to pending)', uploadRes.status, `uploader="${uploadRes.data.uploader}"`);

    const pendingBlocked = await api('GET', `/api/files/${fileId}/download`, { token: tokenB });
    assert.strictEqual(pendingBlocked.status, 403);
    record('GET /api/files/:id/download (pending blocked for other students)', pendingBlocked.status);

    const publishRes = await api('PATCH', `/api/files/${fileId}`, {
        token: tokenAdmin,
        body: { status: 'published' },
    });
    assert.strictEqual(publishRes.status, 200);
    assert.strictEqual(publishRes.data.status, 'published');
    record('PATCH /api/files/:id (Admin initializes/publishes)', publishRes.status);

    const listRes = await api('GET', '/api/files', { token: tokenA });
    assert.strictEqual(listRes.status, 200);
    assert.ok(listRes.data.some((f) => f.id === fileId && f.uploader === 'Alice Sharma'));
    record('GET /api/files', listRes.status);

    const oneRes = await api('GET', `/api/files/${fileId}`, { token: tokenA });
    assert.strictEqual(oneRes.status, 200);
    assert.strictEqual(oneRes.data.name, 'test_notes.txt');
    record('GET /api/files/:id', oneRes.status);

    const dlRes = await api('GET', `/api/files/${fileId}/download`, { token: tokenB });
    assert.strictEqual(dlRes.status, 200);
    assert.strictEqual(dlRes.data, 'Hello Campus Vault MySQL!');
    const afterDl = await api('GET', `/api/files/${fileId}`, { token: tokenA });
    assert.strictEqual(Number(afterDl.data.downloads), 1);
    record('GET /api/files/:id/download', dlRes.status, 'downloads incremented to 1');

    const investigateRes = await api('PATCH', `/api/files/${fileId}`, {
        token: tokenAdmin,
        body: { status: 'under_investigation', moderation_note: 'Suspected exam leak' },
    });
    assert.strictEqual(investigateRes.status, 200);
    assert.strictEqual(investigateRes.data.status, 'under_investigation');
    const blockedUnderInv = await api('GET', `/api/files/${fileId}`, { token: tokenB });
    assert.strictEqual(blockedUnderInv.status, 403);
    record('Under investigation hides file from other students', 403);

    const demoForbidden = await api('POST', '/api/auth/demo-role', {
        token: tokenA,
        body: { role: 'admin' },
    });
    assert.strictEqual(demoForbidden.status, 403);
    record('POST /api/auth/demo-role (non-demo user blocked)', demoForbidden.status);

    const banRes = await api('PATCH', `/api/admin/users/${userBId}/ban`, {
        token: tokenAdmin,
        body: { is_banned: true, ban_reason: 'Leaked material' },
    });
    assert.strictEqual(banRes.status, 200);
    assert.strictEqual(banRes.data.is_banned, true);
    const bannedMe = await api('GET', '/api/auth/me', { token: tokenB });
    assert.strictEqual(bannedMe.status, 403);
    const unbanRes = await api('PATCH', `/api/admin/users/${userBId}/ban`, {
        token: tokenAdmin,
        body: { is_banned: false },
    });
    assert.strictEqual(unbanRes.status, 200);
    assert.strictEqual(unbanRes.data.is_banned, false);
    record('Admin ban & unban user workflow', 200);

    const patchForbidden = await api('PATCH', `/api/files/${fileId}`, {
        token: tokenB,
        body: { name: 'Hacked.txt' },
    });
    assert.strictEqual(patchForbidden.status, 403);
    record('PATCH /api/files/:id (User B blocked)', patchForbidden.status);

    const delForbidden = await api('DELETE', `/api/files/${fileId}`, { token: tokenB });
    assert.strictEqual(delForbidden.status, 403);
    record('DELETE /api/files/:id (User B blocked)', delForbidden.status);

    const patchOk = await api('PATCH', `/api/files/${fileId}`, {
        token: tokenA,
        body: { name: 'dbms_notes_v2.txt', subject: 'BCNF', location_id: 'fee' },
    });
    assert.strictEqual(patchOk.status, 200);
    assert.strictEqual(patchOk.data.name, 'dbms_notes_v2.txt');
    assert.strictEqual(patchOk.data.location_id, 'fee');
    record('PATCH /api/files/:id (User A owner)', patchOk.status);

    const delOk = await api('DELETE', `/api/files/${fileId}`, { token: tokenA });
    assert.strictEqual(delOk.status, 200);
    const diskExists = await fs.access(path.join(PROJECT_DIR, 'server', 'uploads', storagePath)).then(() => true).catch(() => false);
    assert.strictEqual(diskExists, false);
    record('DELETE /api/files/:id (User A owner)', delOk.status, 'removed from DB and disk');

    const forgotRes = await api('POST', '/api/auth/forgot-password', { body: { email: emailA } });
    assert.strictEqual(forgotRes.status, 200);
    await new Promise((r) => setTimeout(r, 150));
    const match = serverLogs.match(/reset_token=([a-f0-9]+)/);
    assert.ok(match, 'Reset token was not logged in server console');
    const resetToken = match[1];
    record('POST /api/auth/forgot-password', forgotRes.status, 'reset link logged in console');

    const resetRes = await api('POST', '/api/auth/reset-password', {
        body: { token: resetToken, password: 'NewPassword123!' },
    });
    assert.strictEqual(resetRes.status, 200);
    const signinNew = await api('POST', '/api/auth/signin', {
        body: { email: emailA, password: 'NewPassword123!' },
    });
    assert.strictEqual(signinNew.status, 200);
    record('POST /api/auth/reset-password', resetRes.status, 'signed in with new password');

    const updatePwd = await api('POST', '/api/auth/update-password', {
        token: signinNew.data.token,
        body: { password: 'FinalPassword123!' },
    });
    assert.strictEqual(updatePwd.status, 200);
    record('POST /api/auth/update-password', updatePwd.status);
} finally {
    // Only delete the two test users created in this run (cascades to their profiles/files)
    await pool.execute('DELETE FROM users WHERE email IN (?, ?, ?)', [emailA, emailB, emailAdmin]).catch(() => {});
    serverProc.kill();
    await pool.end();
}
