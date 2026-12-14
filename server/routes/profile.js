import { Router } from 'express';
import crypto from 'crypto';
import pool from '../db.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();

/**
 * GET /api/profile
 * Returns the logged-in user's academic profile.
 */
router.get('/', requireAuth, async (req, res, next) => {
    try {
        const [rows] = await pool.execute(
            `SELECT p.id, p.user_id, u.email, p.name, p.branch, p.year, p.bio, p.created_at
             FROM profiles p
             JOIN users u ON u.id = p.user_id
             WHERE p.user_id = ?
             LIMIT 1`,
            [req.user.id]
        );
        return res.json({ profile: rows[0] || null });
    } catch (err) {
        return next(err);
    }
});

/**
 * PUT /api/profile
 * Creates or updates the logged-in user's academic profile.
 */
router.put('/', requireAuth, async (req, res, next) => {
    const fallbackName = req.user.username || req.user.email.split('@')[0];
    const name = (req.body?.name || '').trim() || fallbackName;
    const branch = (req.body?.branch || '').trim() || 'Computer Science & Engineering';
    const year = (req.body?.year || '').trim() || '3rd Year (Sem 3)';
    const bio = (req.body?.bio || '').trim() || 'Student at Chitkara University exploring technology.';

    try {
        const profileId = crypto.randomUUID();
        await pool.execute(
            `INSERT INTO profiles (id, user_id, name, branch, year, bio)
             VALUES (?, ?, ?, ?, ?, ?)
             ON DUPLICATE KEY UPDATE
               name = VALUES(name),
               branch = VALUES(branch),
               year = VALUES(year),
               bio = VALUES(bio)`,
            [profileId, req.user.id, name, branch, year, bio]
        );

        const [rows] = await pool.execute(
            `SELECT p.id, p.user_id, u.email, p.name, p.branch, p.year, p.bio, p.created_at
             FROM profiles p
             JOIN users u ON u.id = p.user_id
             WHERE p.user_id = ?
             LIMIT 1`,
            [req.user.id]
        );

        return res.json({ profile: rows[0] });
    } catch (err) {
        return next(err);
    }
});

export default router;
