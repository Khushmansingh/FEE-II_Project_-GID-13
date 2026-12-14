-- ============================================================================
-- Campus Vault — All Application SQL Queries
-- Every query below is executed via mysql2/promise with ? placeholders.
-- ============================================================================

USE campus_vault;

-- ----------------------------------------------------------------------------
-- AUTHENTICATION QUERIES (server/routes/auth.js)
-- ----------------------------------------------------------------------------

-- [1] Check if an email is already registered during sign-up
-- Route: POST /api/auth/signup | File: server/routes/auth.js
SELECT id FROM users WHERE email = ? LIMIT 1;

-- [2] Create a new user account with a bcrypt-hashed password
-- Route: POST /api/auth/signup | File: server/routes/auth.js
INSERT INTO users (id, email, username, password_hash)
VALUES (?, ?, ?, ?);

-- [3] Create the default academic profile for a newly signed-up user
-- Route: POST /api/auth/signup | File: server/routes/auth.js
INSERT INTO profiles (id, user_id, name, branch, year, bio)
VALUES (?, ?, ?, ?, ?, ?);

-- [4] Look up a user by email during sign-in (includes password_hash for bcrypt.compare)
-- Route: POST /api/auth/signin | File: server/routes/auth.js
SELECT id, email, username, password_hash, created_at
FROM users
WHERE email = ?
LIMIT 1;

-- [5] Get the currently authenticated user's basic account info
-- Route: GET /api/auth/me | File: server/routes/auth.js
SELECT id, email, username, created_at
FROM users
WHERE id = ?
LIMIT 1;

-- [6] Get the currently authenticated user's academic profile
-- Route: GET /api/auth/me | File: server/routes/auth.js
SELECT id, user_id, name, branch, year, bio, created_at
FROM profiles
WHERE user_id = ?
LIMIT 1;

-- [7] Find user by email to issue a password reset token
-- Route: POST /api/auth/forgot-password | File: server/routes/auth.js
SELECT id, email, username
FROM users
WHERE email = ?
LIMIT 1;

-- [8] Save SHA-256 hash of password reset token and expiration timestamp
-- Route: POST /api/auth/forgot-password | File: server/routes/auth.js
UPDATE users
SET reset_token_hash = ?, reset_token_expires = ?
WHERE id = ?;

-- [9] Find user matching an unexpired password reset token hash
-- Route: POST /api/auth/reset-password | File: server/routes/auth.js
SELECT id, email
FROM users
WHERE reset_token_hash = ? AND reset_token_expires > NOW()
LIMIT 1;

-- [10] Update password hash and clear the reset token after reset
-- Route: POST /api/auth/reset-password | File: server/routes/auth.js
UPDATE users
SET password_hash = ?, reset_token_hash = NULL, reset_token_expires = NULL
WHERE id = ?;

-- [11] Update password for an already logged-in user
-- Route: POST /api/auth/update-password | File: server/routes/auth.js
UPDATE users
SET password_hash = ?
WHERE id = ?;


-- ----------------------------------------------------------------------------
-- FILE RESOURCE QUERIES (server/routes/files.js)
-- ----------------------------------------------------------------------------

-- [12] List all uploaded resources ordered newest first (uploader resolved via profiles/users)
-- Route: GET /api/files | File: server/routes/files.js
SELECT f.id, f.user_id, f.location_id, f.name, f.size_bytes, f.storage_path, f.downloads, f.subject,
       COALESCE(p.name, u.username, 'Anonymous') AS uploader,
       f.file_type, f.created_at
FROM files f
JOIN users u ON u.id = f.user_id
LEFT JOIN profiles p ON p.user_id = f.user_id
ORDER BY f.created_at DESC;

-- [13] Fetch a single resource by its UUID (uploader resolved via profiles/users)
-- Route: GET /api/files/:id | File: server/routes/files.js
SELECT f.id, f.user_id, f.location_id, f.name, f.size_bytes, f.storage_path, f.downloads, f.subject,
       COALESCE(p.name, u.username, 'Anonymous') AS uploader,
       f.file_type, f.created_at
FROM files f
JOIN users u ON u.id = f.user_id
LEFT JOIN profiles p ON p.user_id = f.user_id
WHERE f.id = ?
LIMIT 1;

-- [14] Verify that the chosen course location exists before inserting a file
-- Route: POST /api/files | File: server/routes/files.js
SELECT id
FROM locations
WHERE id = ?
LIMIT 1;

-- [15] Insert a newly uploaded file's metadata into the files table
-- Route: POST /api/files | File: server/routes/files.js
INSERT INTO files (id, user_id, location_id, name, size_bytes, storage_path, downloads, subject, file_type)
VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?);

-- [16] Check file existence and owner user_id before editing
-- Route: PATCH /api/files/:id | File: server/routes/files.js
SELECT id, user_id, name, subject, location_id
FROM files
WHERE id = ?
LIMIT 1;

-- [17] Update file metadata (only when owned by the logged-in user)
-- Route: PATCH /api/files/:id | File: server/routes/files.js
UPDATE files
SET name = ?, subject = ?, location_id = ?
WHERE id = ? AND user_id = ?;

-- [18] Check file existence, owner user_id, and disk storage_path before deleting
-- Route: DELETE /api/files/:id | File: server/routes/files.js
SELECT id, user_id, storage_path
FROM files
WHERE id = ?
LIMIT 1;

-- [19] Delete file metadata row (only when owned by the logged-in user)
-- Route: DELETE /api/files/:id | File: server/routes/files.js
DELETE FROM files
WHERE id = ? AND user_id = ?;

-- [20] Look up file path and name before serving a download
-- Route: GET /api/files/:id/download | File: server/routes/files.js
SELECT id, name, storage_path, downloads
FROM files
WHERE id = ?
LIMIT 1;

-- [21] Atomically increment the download counter on download
-- Route: GET /api/files/:id/download | File: server/routes/files.js
UPDATE files
SET downloads = downloads + 1
WHERE id = ?;


-- ----------------------------------------------------------------------------
-- PROFILE QUERIES (server/routes/profile.js)
-- ----------------------------------------------------------------------------

-- [22] Fetch the logged-in user's profile joined with their account email
-- Route: GET /api/profile | File: server/routes/profile.js
SELECT p.id, p.user_id, u.email, p.name, p.branch, p.year, p.bio, p.created_at
FROM profiles p
JOIN users u ON u.id = p.user_id
WHERE p.user_id = ?
LIMIT 1;

-- [23] Create or update the logged-in user's profile (upsert by unique user_id)
-- Route: PUT /api/profile | File: server/routes/profile.js
INSERT INTO profiles (id, user_id, name, branch, year, bio)
VALUES (?, ?, ?, ?, ?, ?)
ON DUPLICATE KEY UPDATE
  name = VALUES(name),
  branch = VALUES(branch),
  year = VALUES(year),
  bio = VALUES(bio);
