import jwt from 'jsonwebtoken';

/**
 * Middleware that verifies the Bearer JWT and attaches req.user.
 */
export function requireAuth(req, res, next) {
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;

    if (!token) {
        return res.status(401).json({ error: 'Authentication required.' });
    }

    try {
        const decoded = jwt.verify(token, process.env.JWT_SECRET);
        req.user = {
            id: decoded.sub,
            email: decoded.email,
            username: decoded.username,
        };
        return next();
    } catch {
        return res.status(401).json({ error: 'Invalid or expired session token.' });
    }
}
