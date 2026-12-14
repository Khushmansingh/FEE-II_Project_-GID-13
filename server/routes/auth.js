import { Router } from 'express';
import crypto from 'crypto';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import pool from '../db.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();
const SALT_ROUNDS = 10;
const RESET_TOKEN_TTL_MS = 15 * 60 * 1000; // 15 minutes

function signToken(user) {
    return jwt.sign(
        { sub: user.id, email: user.email, username: user.username },
        process.env.JWT_SECRET,
        { expiresIn: '7d' }
    );
}

/**
 * POST /api/auth/signup
 * Creates a new user and default academic profile inside a transaction.
 */
router.post('/signup', async (req, res, next) => {
    const email = (req.body?.email || '').trim().toLowerCase();
    const password = req.body?.password || '';
    const username = (req.body?.username || '').trim();

    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return res.status(400).json({ error: 'Please provide a valid email address.' });
    }
    if (password.length < 8) {
        return res.status(400).json({ error: 'Password must be at least 8 characters.' });
    }
    if (username.length < 3 || !/^[a-zA-Z0-9_.-]+$/.test(username)) {
        return res.status(400).json({
            error: 'Username must be at least 3 characters (letters, numbers, _, ., -).',
        });
    }

    let conn;
    try {
        const [existing] = await pool.execute(
            'SELECT id FROM users WHERE email = ? LIMIT 1',
            [email]
        );
        if (existing.length > 0) {
            return res.status(409).json({ error: 'An account with this email already exists.' });
        }

        const userId = crypto.randomUUID();
        const profileId = crypto.randomUUID();
        const passwordHash = await bcrypt.hash(password, SALT_ROUNDS);

        conn = await pool.getConnection();
        await conn.beginTransaction();

        await conn.execute(
            'INSERT INTO users (id, email, username, password_hash) VALUES (?, ?, ?, ?)',
            [userId, email, username, passwordHash]
        );

        await conn.execute(
            'INSERT INTO profiles (id, user_id, name, branch, year, bio) VALUES (?, ?, ?, ?, ?, ?)',
            [
                profileId,
                userId,
                username,
                'Computer Science & Engineering',
                '3rd Year (Sem 3)',
                'Student at Chitkara University exploring technology.',
            ]
        );

        await conn.commit();

        const user = { id: userId, email, username };
        const [profileRows] = await pool.execute(
            'SELECT id, user_id, name, branch, year, bio, created_at FROM profiles WHERE user_id = ? LIMIT 1',
            [userId]
        );

        return res.status(201).json({
            token: signToken(user),
            user,
            profile: profileRows[0] || null,
        });
    } catch (err) {
        if (conn) await conn.rollback().catch(() => {});
        return next(err);
    } finally {
        if (conn) conn.release();
    }
});

/**
 * POST /api/auth/signin
 * Verifies email and password, returns JWT, user, and profile.
 */
router.post('/signin', async (req, res, next) => {
    const email = (req.body?.email || '').trim().toLowerCase();
    const password = req.body?.password || '';

    if (!email || !password) {
        return res.status(400).json({ error: 'Email and password are required.' });
    }

    try {
        const [rows] = await pool.execute(
            'SELECT id, email, username, password_hash, created_at FROM users WHERE email = ? LIMIT 1',
            [email]
        );
        if (rows.length === 0) {
            return res.status(401).json({ error: 'Invalid email or password.' });
        }

        const dbUser = rows[0];
        const valid = await bcrypt.compare(password, dbUser.password_hash);
        if (!valid) {
            return res.status(401).json({ error: 'Invalid email or password.' });
        }

        const [profileRows] = await pool.execute(
            'SELECT id, user_id, name, branch, year, bio, created_at FROM profiles WHERE user_id = ? LIMIT 1',
            [dbUser.id]
        );

        const user = {
            id: dbUser.id,
            email: dbUser.email,
            username: dbUser.username,
            created_at: dbUser.created_at,
        };

        return res.json({
            token: signToken(user),
            user,
            profile: profileRows[0] || null,
        });
    } catch (err) {
        return next(err);
    }
});

/**
 * GET /api/auth/me
 * Returns the currently authenticated user and their profile.
 */
router.get('/me', requireAuth, async (req, res, next) => {
    try {
        const [userRows] = await pool.execute(
            'SELECT id, email, username, created_at FROM users WHERE id = ? LIMIT 1',
            [req.user.id]
        );
        if (userRows.length === 0) {
            return res.status(401).json({ error: 'User account not found.' });
        }

        const [profileRows] = await pool.execute(
            'SELECT id, user_id, name, branch, year, bio, created_at FROM profiles WHERE user_id = ? LIMIT 1',
            [req.user.id]
        );

        return res.json({
            user: userRows[0],
            profile: profileRows[0] || null,
        });
    } catch (err) {
        return next(err);
    }
});

/**
 * POST /api/auth/forgot-password
 * Generates an expiring reset token and logs the reset link to the server console.
 */
router.post('/forgot-password', async (req, res, next) => {
    const email = (req.body?.email || '').trim().toLowerCase();
    if (!email) {
        return res.status(400).json({ error: 'Email is required.' });
    }

    try {
        const [rows] = await pool.execute(
            'SELECT id, email, username FROM users WHERE email = ? LIMIT 1',
            [email]
        );

        if (rows.length > 0) {
            const rawToken = crypto.randomBytes(32).toString('hex');
            const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
            const expiresAt = new Date(Date.now() + RESET_TOKEN_TTL_MS);

            await pool.execute(
                'UPDATE users SET reset_token_hash = ?, reset_token_expires = ? WHERE id = ?',
                [tokenHash, expiresAt, rows[0].id]
            );

            const clientUrl = process.env.CLIENT_URL || 'http://localhost:2100';
            const resetLink = `${clientUrl}/?reset_token=${rawToken}`;
            console.log(`\n[Campus Vault] Password reset link for ${rows[0].email} (expires in 15 min):\n${resetLink}\n`);
        }

        return res.json({
            message: 'If an account exists for that email, a password reset link has been printed in the server console.',
        });
    } catch (err) {
        return next(err);
    }
});

/**
 * POST /api/auth/reset-password
 * Validates the reset token, updates the password, and clears the token.
 */
router.post('/reset-password', async (req, res, next) => {
    const token = (req.body?.token || '').trim();
    const password = req.body?.password || '';

    if (!token) {
        return res.status(400).json({ error: 'Reset token is required.' });
    }
    if (password.length < 6) {
        return res.status(400).json({ error: 'Password must be at least 6 characters.' });
    }

    try {
        const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
        const [rows] = await pool.execute(
            'SELECT id, email FROM users WHERE reset_token_hash = ? AND reset_token_expires > NOW() LIMIT 1',
            [tokenHash]
        );

        if (rows.length === 0) {
            return res.status(400).json({ error: 'Invalid or expired password reset link.' });
        }

        const passwordHash = await bcrypt.hash(password, SALT_ROUNDS);
        await pool.execute(
            'UPDATE users SET password_hash = ?, reset_token_hash = NULL, reset_token_expires = NULL WHERE id = ?',
            [passwordHash, rows[0].id]
        );

        return res.json({ message: 'Password updated successfully.' });
    } catch (err) {
        return next(err);
    }
});

/**
 * POST /api/auth/update-password
 * Updates the password for an already authenticated user.
 */
router.post('/update-password', requireAuth, async (req, res, next) => {
    const password = req.body?.password || '';
    if (password.length < 6) {
        return res.status(400).json({ error: 'Password must be at least 6 characters.' });
    }

    try {
        const passwordHash = await bcrypt.hash(password, SALT_ROUNDS);
        await pool.execute(
            'UPDATE users SET password_hash = ? WHERE id = ?',
            [passwordHash, req.user.id]
        );
        return res.json({ message: 'Password updated successfully.' });
    } catch (err) {
        return next(err);
    }
});

export default router;
