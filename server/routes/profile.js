import { Router } from 'express';
import { supaRest } from '../supabase.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();

function normalizeProfile(row) {
    if (!row) return null;
    return {
        ...row,
        user_id: row.id,
    };
}

/**
 * GET /api/profile
 * Returns the logged-in user's academic profile from Supabase.
 */
router.get('/', requireAuth, async (req, res, next) => {
    try {
        const rows = await supaRest(`profiles?id=eq.${encodeURIComponent(req.user.id)}&select=*&limit=1`);
        return res.json({ profile: normalizeProfile(rows[0] || null) });
    } catch (err) {
        return next(err);
    }
});

/**
 * PUT /api/profile
 * Creates or updates the logged-in user's academic profile in Supabase.
 */
router.put('/', requireAuth, async (req, res, next) => {
    const fallbackName = req.user.username || req.user.email.split('@')[0];
    const name = (req.body?.name || '').trim() || fallbackName;
    const branch = (req.body?.branch || '').trim() || 'Computer Science & Engineering';
    const year = (req.body?.year || '').trim() || '3rd Year (Sem 3)';
    const bio = (req.body?.bio || '').trim() || 'Student at Chitkara University exploring technology.';

    try {
        const rows = await supaRest('profiles', {
            method: 'POST',
            headers: { Prefer: 'resolution=merge-duplicates,return=representation' },
            body: JSON.stringify({
                id: req.user.id,
                email: req.user.email,
                name,
                branch,
                year,
                bio,
            }),
        });

        return res.json({ profile: normalizeProfile(rows[0] || null) });
    } catch (err) {
        return next(err);
    }
});

export default router;
