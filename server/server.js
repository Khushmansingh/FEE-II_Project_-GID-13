import express from 'express';
import dotenv from 'dotenv';
import path from 'path';
import multer from 'multer';
import { fileURLToPath } from 'url';
import { supaRest, SUPABASE_URL } from './supabase.js';
import authRoutes from './routes/auth.js';
import filesRoutes from './routes/files.js';
import profileRoutes from './routes/profile.js';
import adminRoutes from './routes/admin.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.resolve(__dirname, '.env') });

if (!process.env.JWT_SECRET) {
    console.error('Missing JWT_SECRET in server/.env');
    process.exit(1);
}

const app = express();
const PORT = Number(process.env.PORT || 4000);

app.use(express.json());

app.get('/api/health', async (_req, res) => {
    try {
        await supaRest('files?select=id&limit=1');
        return res.json({ status: 'ok', database: 'supabase', url: SUPABASE_URL });
    } catch (err) {
        return res.status(500).json({ status: 'error', error: err.message });
    }
});

app.use('/api/auth', authRoutes);
app.use('/api/files', filesRoutes);
app.use('/api/profile', profileRoutes);
app.use('/api/admin', adminRoutes);

app.use((err, _req, res, _next) => {
    if (err instanceof multer.MulterError) {
        if (err.code === 'LIMIT_FILE_SIZE') {
            return res.status(400).json({ error: 'File size must not exceed 25 MB.' });
        }
        return res.status(400).json({ error: err.message });
    }

    console.error('Server error:', err);
    return res.status(500).json({ error: err.message || 'Internal server error.' });
});

app.listen(PORT, () => {
    console.info(`Campus Vault API listening on http://localhost:${PORT} (Supabase: ${SUPABASE_URL})`);
});
