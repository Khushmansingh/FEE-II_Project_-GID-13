import jwt from 'jsonwebtoken';
import { supaAuthAdmin } from '../supabase.js';

const DEMO_ADMIN_EMAIL = 'admin@campusvolt.com';

export function extractUserRole(supaUser) {
    const metaRole = supaUser?.app_metadata?.role;
    if (metaRole === 'admin' || metaRole === 'student') return metaRole;
    return supaUser?.email?.toLowerCase() === DEMO_ADMIN_EMAIL ? 'admin' : 'student';
}

/**
 * Middleware that verifies the Bearer JWT, loads live role/ban state from Supabase Auth, and attaches req.user.
 */
export async function requireAuth(req, res, next) {
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;

    if (!token) {
        return res.status(401).json({ error: 'Authentication required.' });
    }

    let decoded;
    try {
        decoded = jwt.verify(token, process.env.JWT_SECRET);
    } catch {
        return res.status(401).json({ error: 'Invalid or expired session token.' });
    }

    try {
        const user = await supaAuthAdmin(`users/${encodeURIComponent(decoded.sub)}`);
        if (!user || !user.id) {
            return res.status(401).json({ error: 'User account not found.' });
        }

        if (user.app_metadata?.is_banned) {
            const reason = user.app_metadata?.ban_reason ? ` Reason: ${user.app_metadata.ban_reason}` : '';
            return res.status(403).json({
                error: `Your account has been banned.${reason}`,
                banned: true,
            });
        }

        req.user = {
            id: user.id,
            email: user.email,
            username: user.user_metadata?.username || user.email?.split('@')[0] || 'Student',
            role: extractUserRole(user),
        };
        return next();
    } catch (err) {
        if (err.status === 404) {
            return res.status(401).json({ error: 'User account not found.' });
        }
        return next(err);
    }
}

/**
 * Middleware that restricts access to admin users.
 */
export function requireAdmin(req, res, next) {
    if (req.user?.role !== 'admin') {
        return res.status(403).json({ error: 'Admin privileges required.' });
    }
    return next();
}
