import { Router } from 'express';
import { supaAuthAdmin, supaRest, getModerationMap } from '../supabase.js';
import { requireAuth, requireAdmin, extractUserRole } from '../middleware/auth.js';

const router = Router();
const DEMO_ADMIN_EMAIL = 'admin@campusvolt.com';

router.use(requireAuth, requireAdmin);

async function listAllAuthUsers() {
    const all = [];
    let page = 1;
    const perPage = 100;
    while (true) {
        const data = await supaAuthAdmin(`users?page=${page}&per_page=${perPage}`);
        const batch = data?.users || [];
        all.push(...batch);
        if (batch.length < perPage) break;
        page += 1;
    }
    return all;
}

/**
 * GET /api/admin/users
 * Lists all Supabase users with their profile name, role, ban state, and upload count.
 */
router.get('/users', async (_req, res, next) => {
    try {
        const [authUsers, profiles, modMap] = await Promise.all([
            listAllAuthUsers(),
            supaRest('profiles?select=id,name'),
            getModerationMap(),
        ]);

        const profileNameById = new Map((profiles || []).map(p => [p.id, p.name]));
        const uploadCounts = {};
        Object.values(modMap).forEach(entry => {
            if (entry?.user_id) {
                uploadCounts[entry.user_id] = (uploadCounts[entry.user_id] || 0) + 1;
            }
        });

        const formatted = authUsers
            .map(u => ({
                id: u.id,
                email: u.email,
                username: u.user_metadata?.username || u.email?.split('@')[0] || 'Student',
                display_name: profileNameById.get(u.id) || u.user_metadata?.username || u.email?.split('@')[0],
                role: extractUserRole(u),
                is_banned: Boolean(u.app_metadata?.is_banned),
                ban_reason: u.app_metadata?.ban_reason || null,
                banned_at: u.app_metadata?.banned_at || null,
                upload_count: uploadCounts[u.id] || 0,
                created_at: u.created_at,
            }))
            .sort((a, b) => new Date(b.created_at) - new Date(a.created_at));

        return res.json(formatted);
    } catch (err) {
        return next(err);
    }
});

/**
 * PATCH /api/admin/users/:id/ban
 * Bans or unbans a Supabase user via app_metadata.
 */
router.patch('/users/:id/ban', async (req, res, next) => {
    const targetId = req.params.id;
    const isBanned = Boolean(req.body?.is_banned);
    const banReason = req.body?.ban_reason ? String(req.body.ban_reason).trim().slice(0, 255) : null;

    if (targetId === req.user.id) {
        return res.status(400).json({ error: 'You cannot ban your own account.' });
    }

    try {
        const existing = await supaAuthAdmin(`users/${encodeURIComponent(targetId)}`);
        if (!existing || !existing.id) {
            return res.status(404).json({ error: 'User not found.' });
        }
        if ((existing.email || '').toLowerCase() === DEMO_ADMIN_EMAIL) {
            return res.status(400).json({ error: 'The demo admin account cannot be banned.' });
        }

        const nextMeta = {
            ...(existing.app_metadata || {}),
            is_banned: isBanned,
            ban_reason: isBanned ? (banReason || 'Violated Campus Vault guidelines.') : null,
            banned_at: isBanned ? new Date().toISOString() : null,
        };

        const updated = await supaAuthAdmin(`users/${encodeURIComponent(targetId)}`, {
            method: 'PUT',
            body: JSON.stringify({ app_metadata: nextMeta }),
        });

        return res.json({
            id: updated.id,
            email: updated.email,
            username: updated.user_metadata?.username || updated.email?.split('@')[0],
            role: extractUserRole(updated),
            is_banned: Boolean(updated.app_metadata?.is_banned),
            ban_reason: updated.app_metadata?.ban_reason || null,
            banned_at: updated.app_metadata?.banned_at || null,
        });
    } catch (err) {
        if (err.status === 404) {
            return res.status(404).json({ error: 'User not found.' });
        }
        return next(err);
    }
});

/**
 * PATCH /api/admin/users/:id/role
 * Updates a Supabase user's role between 'student' and 'admin'.
 */
router.patch('/users/:id/role', async (req, res, next) => {
    const targetId = req.params.id;
    const role = req.body?.role;

    if (role !== 'student' && role !== 'admin') {
        return res.status(400).json({ error: 'Role must be "student" or "admin".' });
    }
    if (targetId === req.user.id) {
        return res.status(400).json({ error: 'Use the top-right demo role switcher to change your own role.' });
    }

    try {
        const existing = await supaAuthAdmin(`users/${encodeURIComponent(targetId)}`);
        const updated = await supaAuthAdmin(`users/${encodeURIComponent(targetId)}`, {
            method: 'PUT',
            body: JSON.stringify({
                app_metadata: {
                    ...(existing.app_metadata || {}),
                    role,
                },
            }),
        });
        return res.json({ id: updated.id, role: extractUserRole(updated) });
    } catch (err) {
        if (err.status === 404) {
            return res.status(404).json({ error: 'User not found.' });
        }
        return next(err);
    }
});

export default router;
