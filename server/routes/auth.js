import { Router } from 'express';
import jwt from 'jsonwebtoken';
import { supaAuthAdmin, supaAuthPublic, supaRest } from '../supabase.js';
import { requireAuth, extractUserRole } from '../middleware/auth.js';

const router = Router();
const DEMO_ADMIN_EMAIL = 'admin@campusvolt.com';

function signToken(user) {
    return jwt.sign(
        { sub: user.id, email: user.email, username: user.username, role: user.role || 'student' },
        process.env.JWT_SECRET,
        { expiresIn: '7d' }
    );
}

function toAppUser(supaUser) {
    return {
        id: supaUser.id,
        email: supaUser.email,
        username: supaUser.user_metadata?.username || supaUser.email?.split('@')[0] || 'Student',
        role: extractUserRole(supaUser),
        created_at: supaUser.created_at,
    };
}

function normalizeProfile(row) {
    if (!row) return null;
    return {
        ...row,
        user_id: row.id,
    };
}

async function fetchProfileById(userId) {
    const rows = await supaRest(`profiles?id=eq.${encodeURIComponent(userId)}&select=*&limit=1`);
    return normalizeProfile(rows[0] || null);
}

/**
 * POST /api/auth/signup
 * Creates a new Supabase Auth user (auto-confirmed) and default profile in Supabase.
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

    try {
        const role = email === DEMO_ADMIN_EMAIL ? 'admin' : 'student';
        const createdUser = await supaAuthAdmin('users', {
            method: 'POST',
            body: JSON.stringify({
                email,
                password,
                email_confirm: true,
                user_metadata: { username },
                app_metadata: { role, is_banned: false },
            }),
        });

        await supaRest('profiles', {
            method: 'POST',
            headers: { Prefer: 'resolution=merge-duplicates,return=representation' },
            body: JSON.stringify({
                id: createdUser.id,
                email,
                name: username,
                branch: 'Computer Science & Engineering',
                year: '3rd Year (Sem 3)',
                bio: role === 'admin'
                    ? 'Campus Vault Administrator.'
                    : 'Student at Chitkara University exploring technology.',
            }),
        });

        const user = toAppUser(createdUser);
        const profile = await fetchProfileById(createdUser.id);

        return res.status(201).json({
            token: signToken(user),
            user,
            profile,
        });
    } catch (err) {
        if (err.status === 422 || /already/i.test(err.message)) {
            return res.status(409).json({ error: 'An account with this email already exists.' });
        }
        return next(err);
    }
});

/**
 * POST /api/auth/signin
 * Verifies email and password against Supabase Auth, checks ban status, and returns JWT + profile.
 */
router.post('/signin', async (req, res, next) => {
    const email = (req.body?.email || '').trim().toLowerCase();
    const password = req.body?.password || '';

    if (!email || !password) {
        return res.status(400).json({ error: 'Email and password are required.' });
    }

    try {
        const authData = await supaAuthPublic('token?grant_type=password', {
            method: 'POST',
            body: JSON.stringify({ email, password }),
        });

        const supaUser = await supaAuthAdmin(`users/${encodeURIComponent(authData.user.id)}`);
        if (supaUser.app_metadata?.is_banned) {
            const reason = supaUser.app_metadata?.ban_reason
                ? ` Reason: ${supaUser.app_metadata.ban_reason}`
                : '';
            return res.status(403).json({
                error: `Your account has been banned.${reason}`,
                banned: true,
            });
        }

        const user = toAppUser(supaUser);
        const profile = await fetchProfileById(supaUser.id);

        return res.json({
            token: signToken(user),
            user,
            profile,
        });
    } catch (err) {
        if (err.status === 400 || err.status === 401 || /invalid/i.test(err.message)) {
            return res.status(401).json({ error: 'Invalid email or password.' });
        }
        return next(err);
    }
});

/**
 * GET /api/auth/me
 * Returns the currently authenticated user and their profile from Supabase.
 */
router.get('/me', requireAuth, async (req, res, next) => {
    try {
        const profile = await fetchProfileById(req.user.id);
        return res.json({
            user: req.user,
            profile,
        });
    } catch (err) {
        return next(err);
    }
});

/**
 * POST /api/auth/forgot-password
 * Triggers Supabase password recovery email.
 */
router.post('/forgot-password', async (req, res, next) => {
    const email = (req.body?.email || '').trim().toLowerCase();
    if (!email) {
        return res.status(400).json({ error: 'Email is required.' });
    }

    try {
        await supaAuthPublic('recover', {
            method: 'POST',
            body: JSON.stringify({ email }),
        });
        return res.json({
            message: 'If an account exists for that email, a password reset link has been sent.',
        });
    } catch (err) {
        return next(err);
    }
});

/**
 * POST /api/auth/update-password
 * Updates the password for an already authenticated user in Supabase Auth.
 */
router.post('/update-password', requireAuth, async (req, res, next) => {
    const password = req.body?.password || '';
    if (password.length < 6) {
        return res.status(400).json({ error: 'Password must be at least 6 characters.' });
    }

    try {
        await supaAuthAdmin(`users/${encodeURIComponent(req.user.id)}`, {
            method: 'PUT',
            body: JSON.stringify({ password }),
        });
        return res.json({ message: 'Password updated successfully.' });
    } catch (err) {
        return next(err);
    }
});

/**
 * POST /api/auth/demo-role
 * Allows admin@campusvolt.com to switch active role between 'student' and 'admin' for demo purposes.
 */
router.post('/demo-role', requireAuth, async (req, res, next) => {
    if (req.user.email.toLowerCase() !== DEMO_ADMIN_EMAIL) {
        return res.status(403).json({ error: 'Demo role switching is only available for admin@campusvolt.com.' });
    }

    const nextRole = req.body?.role;
    if (nextRole !== 'admin' && nextRole !== 'student') {
        return res.status(400).json({ error: 'Role must be either "admin" or "student".' });
    }

    try {
        const existing = await supaAuthAdmin(`users/${encodeURIComponent(req.user.id)}`);
        const updatedSupaUser = await supaAuthAdmin(`users/${encodeURIComponent(req.user.id)}`, {
            method: 'PUT',
            body: JSON.stringify({
                app_metadata: {
                    ...(existing.app_metadata || {}),
                    role: nextRole,
                },
            }),
        });

        const updatedUser = toAppUser(updatedSupaUser);
        return res.json({
            token: signToken(updatedUser),
            user: updatedUser,
        });
    } catch (err) {
        return next(err);
    }
});

export default router;
