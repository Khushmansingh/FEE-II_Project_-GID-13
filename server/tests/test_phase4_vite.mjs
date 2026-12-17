import { spawn } from 'child_process';
import assert from 'assert';
import path from 'path';
import { fileURLToPath } from 'url';
import pool from '../db.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PROJECT_DIR = path.resolve(__dirname, '..', '..');
const VITE_BASE = 'http://localhost:2100';

let logs = '';
const proc = spawn(process.execPath, ['server/dev.js'], {
    cwd: PROJECT_DIR,
    stdio: ['ignore', 'pipe', 'pipe'],
});
proc.stdout.on('data', (d) => { logs += d.toString(); });
proc.stderr.on('data', (d) => { logs += d.toString(); });

async function waitForViteAndApi() {
    for (let i = 0; i < 40; i++) {
        try {
            const [htmlRes, apiRes] = await Promise.all([
                fetch(`${VITE_BASE}/`),
                fetch(`${VITE_BASE}/api/health`),
            ]);
            if (htmlRes.ok && apiRes.ok) return;
        } catch {
            // wait
        }
        await new Promise((r) => setTimeout(r, 300));
    }
    throw new Error('Vite/Express did not become ready in time:\n' + logs);
}

async function api(method, urlPath, { token, body, formData } = {}) {
    const headers = {};
    if (token) headers.Authorization = `Bearer ${token}`;
    if (body && !formData) headers['Content-Type'] = 'application/json';
    const res = await fetch(`${VITE_BASE}${urlPath}`, {
        method,
        headers,
        body: formData || (body ? JSON.stringify(body) : undefined),
    });
    const ct = res.headers.get('content-type') || '';
    const data = ct.includes('application/json') ? await res.json() : await res.text();
    return { status: res.status, data };
}

const ts = Date.now();
const email = `phase4_${ts}@test.edu`;

try {
    await waitForViteAndApi();
    console.log('[PASS] Vite (:2100) + Express (:4000) proxy ready');

    const signup = await api('POST', '/api/auth/signup', {
        body: { email, password: 'Password123!', username: 'phase4user' },
    });
    assert.strictEqual(signup.status, 201);
    const token = signup.data.token;
    const userId = signup.data.user.id;
    console.log('[PASS] Signup via Vite proxy (201)');

    const badLogin = await api('POST', '/api/auth/signin', {
        body: { email, password: 'WrongPassword!' },
    });
    assert.strictEqual(badLogin.status, 401);
    console.log(`[PASS] Invalid login rejected (${badLogin.status}): ${badLogin.data.error}`);

    await api('POST', '/api/auth/forgot-password', { body: { email } });
    await new Promise((r) => setTimeout(r, 150));
    const match = logs.match(/reset_token=([a-f0-9]+)/);
    assert.ok(match, 'Reset token missing from logs');
    const expiredToken = match[1];
    await pool.execute(
        'UPDATE users SET reset_token_expires = DATE_SUB(NOW(), INTERVAL 5 MINUTE) WHERE id = ?',
        [userId]
    );
    const expiredReset = await api('POST', '/api/auth/reset-password', {
        body: { token: expiredToken, password: 'NewPassword123!' },
    });
    assert.strictEqual(expiredReset.status, 400);
    console.log(`[PASS] Expired reset link rejected (${expiredReset.status}): ${expiredReset.data.error}`);

    const overLimitBuf = Buffer.alloc(25 * 1024 * 1024 + 1, 65);
    const bigFd = new FormData();
    bigFd.append('file', new Blob([overLimitBuf], { type: 'application/octet-stream' }), 'too_big.bin');
    bigFd.append('location_id', 'fee');
    const bigUpload = await api('POST', '/api/files', { token, formData: bigFd });
    assert.strictEqual(bigUpload.status, 400);
    console.log(`[PASS] File > 25 MB rejected (${bigUpload.status}): ${bigUpload.data.error}`);

    const smallFd = new FormData();
    smallFd.append('file', new Blob(['Phase 4 verified content'], { type: 'text/plain' }), 'phase4_note.txt');
    smallFd.append('location_id', 'dbms');
    smallFd.append('subject', 'Transactions');
    const uploadOk = await api('POST', '/api/files', { token, formData: smallFd });
    assert.strictEqual(uploadOk.status, 201);
    const fileId = uploadOk.data.id;
    console.log(`[PASS] Valid upload via Vite proxy (201) id=${fileId}`);

    const delOk = await api('DELETE', `/api/files/${fileId}`, { token });
    assert.strictEqual(delOk.status, 200);
    console.log('[PASS] Delete via Vite proxy (200)');
} finally {
    await pool.execute('DELETE FROM users WHERE email = ?', [email]).catch(() => {});
    proc.kill();
    await pool.end();
}
