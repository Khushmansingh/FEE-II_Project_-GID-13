import mysql from 'mysql2/promise';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.resolve(__dirname, '.env') });

const pool = mysql.createPool({
    host: process.env.DB_HOST || '127.0.0.1',
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'campus_vault',
    allowPublicKeyRetrieval: true,
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0,
});

async function ensureColumn(tableName, columnName, alterSql) {
    const [rows] = await pool.execute(
        `SELECT COUNT(*) AS cnt
         FROM information_schema.COLUMNS
         WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?`,
        [tableName, columnName]
    );
    if (rows[0].cnt === 0) {
        await pool.execute(alterSql);
    }
}

/**
 * Ensures role, ban, and file visibility columns exist on existing databases.
 */
export async function ensureSchema() {
    await ensureColumn(
        'users',
        'role',
        "ALTER TABLE users ADD COLUMN role ENUM('student', 'admin') NOT NULL DEFAULT 'student' AFTER password_hash"
    );
    await ensureColumn(
        'users',
        'is_banned',
        'ALTER TABLE users ADD COLUMN is_banned TINYINT(1) NOT NULL DEFAULT 0 AFTER role'
    );
    await ensureColumn(
        'users',
        'ban_reason',
        'ALTER TABLE users ADD COLUMN ban_reason VARCHAR(255) NULL AFTER is_banned'
    );
    await ensureColumn(
        'users',
        'banned_at',
        'ALTER TABLE users ADD COLUMN banned_at TIMESTAMP NULL AFTER ban_reason'
    );
    await ensureColumn(
        'files',
        'status',
        "ALTER TABLE files ADD COLUMN status ENUM('pending', 'published', 'under_investigation', 'hidden') NOT NULL DEFAULT 'published' AFTER file_type"
    );
    await ensureColumn(
        'files',
        'moderation_note',
        'ALTER TABLE files ADD COLUMN moderation_note VARCHAR(500) NULL AFTER status'
    );
}

export default pool;
