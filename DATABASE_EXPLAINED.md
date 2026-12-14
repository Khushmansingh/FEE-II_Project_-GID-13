# Campus Vault — Database & Backend Explained (`DATABASE_EXPLAINED.md`)

This guide explains how **Campus Vault** stores data, how the React frontend talks to the Express backend and MySQL database, and how to present it in a viva.

---

## 1. Files Created, Edited, and Deleted

```text
FEE-II Project/
├── database/
│   ├── schema.sql                        # [CREATED] Creates campus_vault DB and users, profiles, locations, files tables
│   ├── seed.sql                          # [CREATED] Inserts the 4 course locations (fee, opps, dbms, dis)
│   └── queries.sql                       # [CREATED] Documents every parameterized SQL query used by the backend
├── server/
│   ├── server.js                         # [CREATED] Express API server on port 4000 with /api/health & error handlers
│   ├── db.js                             # [CREATED] MySQL connection pool (mysql2/promise) reading server/.env
│   ├── dev.js                            # [CREATED] Starts both Express (:4000) and Vite (:2100) with one command
│   ├── .env                              # [CREATED, GIT-IGNORED] Real local DB password & JWT secret
│   ├── .env.example                      # [CREATED] Safe template of required environment variables
│   ├── middleware/
│   │   └── auth.js                       # [CREATED] Verifies JWT Bearer token and sets req.user
│   ├── routes/
│   │   ├── auth.js                       # [CREATED] Signup, signin, me, forgot-password, reset-password, update-password
│   │   ├── files.js                      # [CREATED] List, get, upload (multer 25 MB), edit, delete, download
│   │   └── profile.js                    # [CREATED] Get and upsert logged-in user's academic profile
│   ├── tests/
│   │   ├── test_api.mjs                  # [CREATED] Automated API integration test suite (18 checks)
│   │   └── test_phase4_vite.mjs          # [CREATED] Tests Vite proxy (:2100 -> :4000) and edge cases
│   └── uploads/
│       └── .gitkeep                      # [CREATED] Keeps folder in git while uploaded files are git-ignored
├── src/
│   ├── api/
│   │   ├── apiClient.js                  # [CREATED] Stores JWT in localStorage and sends /api/* fetch requests
│   │   ├── filesService.js               # [EDITED] Rewritten to call /api/files instead of Supabase
│   │   └── profileService.js             # [EDITED] Rewritten to call /api/profile instead of Supabase
│   ├── context/
│   │   └── AuthContext.jsx               # [EDITED] JWT session management + ?reset_token= recovery flow
│   ├── components/
│   │   ├── Dashboard.jsx                 # [EDITED] Filters personal stats by file.user_id === user.id
│   │   ├── Home.jsx                      # [EDITED] Uses user.username instead of user_metadata.username
│   │   ├── Profile.jsx                   # [EDITED] Filters "My Uploads" by f.user_id === user.id
│   │   ├── ResourceDetail.jsx            # [EDITED] Ownership check uses note.user_id === user.id
│   │   └── layout/
│   │       ├── Header.jsx                # [EDITED] Uses user.username instead of user_metadata.username
│   │       └── Sidebar.jsx               # [EDITED] Uses user.username instead of user_metadata.username
│   ├── Auth.jsx                          # [EDITED] Updated footer badge text (removed Supabase mention)
│   ├── Browse.jsx                        # [EDITED] Ownership check uses note.user_id === user.id
│   ├── supabaseClient.js                 # [DELETED] Old Supabase browser client
│   ├── Login.jsx                         # [DELETED] Unused legacy Supabase login component
│   ├── SignUp.jsx                        # [DELETED] Unused legacy Supabase signup component
│   └── Nav.jsx                           # [DELETED] Unused legacy Supabase navbar component
├── .env                                  # [DELETED] Old VITE_SUPABASE_* environment file
├── .gitignore                            # [EDITED] Ignores server/.env and server/uploads/*
├── eslint.config.js                      # [EDITED] Added Node globals for server/**/*.js and server/**/*.mjs
├── package.json                          # [EDITED] Removed @supabase/supabase-js; added Express/MySQL deps & dev:all
├── vite.config.js                        # [EDITED] Proxies /api requests from port 2100 to http://localhost:4000
├── supabase_schema.sql                   # [DELETED] Old PostgreSQL/Supabase schema
├── Concept.md                            # [EDITED] Updated master technical documentation for MySQL + Express
├── README.md                             # [EDITED] Updated quickstart and stack documentation
└── DATABASE_EXPLAINED.md                 # [CREATED] This guide
```

---

## 2. Where Data Is Physically Stored

1. **Database tables and rows (MySQL):**
   - Verified with `SELECT @@datadir;`:
     `C:\ProgramData\MySQL\MySQL Server 8.0\Data\`
   - Inside that directory, the `campus_vault` folder (`C:\ProgramData\MySQL\MySQL Server 8.0\Data\campus_vault\`) stores the `.ibd` InnoDB tablespace files for `users`, `profiles`, `locations`, and `files`.
2. **Uploaded study files (local disk):**
   - Stored in:
     `C:\Users\khush\Desktop\Folders\Sem 3\FEE-II Project\server\uploads\`
   - Each file is saved with a unique, sanitized name (`<timestamp>_<random_hex>_<safe_filename>`), while MySQL's `files.storage_path` stores that filename so the server can locate it on download or delete.

---

## 3. Architecture & ER Diagram

### Request Flow
```mermaid
flowchart LR
    Browser["Browser (React SPA on :2100)"] -->|"/api/* (Vite Proxy)"| Express["Express API (:4000)"]
    Express -->|"mysql2/promise (Parameterized SQL)"| MySQL[("MySQL 8 (campus_vault)")]
    Express -->|"multer / fs (File Read & Write)"| Uploads["server/uploads/ Folder"]
```

### Entity-Relationship (ER) Diagram
```mermaid
erDiagram
    users ||--|| profiles : "1:1 (user_id -> users.id)"
    users ||--o{ files : "1:N (user_id -> users.id)"
    locations ||--o{ files : "1:N (location_id -> locations.id)"

    users {
        CHAR_36 id PK
        VARCHAR_255 email UK
        VARCHAR_100 username
        VARCHAR_255 password_hash
        VARCHAR_64 reset_token_hash
        TIMESTAMP reset_token_expires
        TIMESTAMP created_at
    }
    profiles {
        CHAR_36 id PK
        CHAR_36 user_id UK,FK
        VARCHAR_150 name
        VARCHAR_200 branch
        VARCHAR_100 year
        TEXT bio
        TIMESTAMP created_at
    }
    locations {
        VARCHAR_50 id PK
        VARCHAR_100 name
        TIMESTAMP created_at
    }
    files {
        CHAR_36 id PK
        CHAR_36 user_id FK
        VARCHAR_50 location_id FK
        VARCHAR_255 name
        BIGINT size_bytes
        VARCHAR_500 storage_path
        BIGINT downloads
        VARCHAR_255 subject
        VARCHAR_50 file_type
        TIMESTAMP created_at
    }
```

---

## 4. Step-by-Step Trace of Core Actions

### A. Sign Up
1. **Frontend:** User submits the Create Account form in `src/Auth.jsx` → calls `signUp(email, password, username)` in `src/context/AuthContext.jsx` → `apiRequest('/api/auth/signup', { method: 'POST', ... })` in `src/api/apiClient.js`.
2. **Backend:** `router.post('/signup')` in `server/routes/auth.js` validates inputs, hashes the password with `bcrypt.hash(password, 10)`, and runs a MySQL transaction:
   ```sql
   SELECT id FROM users WHERE email = ? LIMIT 1;
   INSERT INTO users (id, email, username, password_hash) VALUES (?, ?, ?, ?);
   INSERT INTO profiles (id, user_id, name, branch, year, bio) VALUES (?, ?, ?, ?, ?, ?);
   ```
3. **Response:** Backend returns a signed JWT + `user` + `profile`. `AuthContext` saves the JWT in `localStorage`.

### B. Login (Sign In)
1. **Frontend:** `Auth.jsx` calls `signIn(email, password)` in `src/context/AuthContext.jsx`.
2. **Backend:** `router.post('/signin')` in `server/routes/auth.js` runs:
   ```sql
   SELECT id, email, username, password_hash, created_at FROM users WHERE email = ? LIMIT 1;
   ```
   It checks the password using `bcrypt.compare(password, dbUser.password_hash)`, fetches the profile:
   ```sql
   SELECT id, user_id, name, branch, year, bio, created_at FROM profiles WHERE user_id = ? LIMIT 1;
   ```
   and returns the JWT.

### C. Upload a File
1. **Frontend:** `src/components/Home.jsx` calls `filesService.uploadFile({ file, locationId, subject })` in `src/api/filesService.js`, which sends `multipart/form-data` to `POST /api/files`.
2. **Backend:** `requireAuth` (`server/middleware/auth.js`) verifies the JWT. `multer` (`server/routes/files.js`) saves the file to `server/uploads/` (25 MB limit, sanitized filename). Then `router.post('/')` runs:
   ```sql
   SELECT id FROM locations WHERE id = ? LIMIT 1;
   INSERT INTO files (id, user_id, location_id, name, size_bytes, storage_path, downloads, subject, file_type)
   VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?);
   ```
   If the `INSERT` fails, the backend deletes the saved file from `server/uploads/` (rollback).

### D. Download a File
1. **Frontend:** `filesService.downloadFile(note)` in `src/api/filesService.js` calls `GET /api/files/:id/download` with the `Authorization: Bearer <token>` header.
2. **Backend:** `router.get('/:id/download')` in `server/routes/files.js`:
   ```sql
   SELECT id, name, storage_path, downloads FROM files WHERE id = ? LIMIT 1;
   ```
   It validates the path with `resolveSafeUploadPath` (blocking `..` path traversal), atomically increments the counter:
   ```sql
   UPDATE files SET downloads = downloads + 1 WHERE id = ?;
   ```
   and streams the file from `server/uploads/` with `res.download(...)`.

### E. Delete a File
1. **Frontend:** `filesService.deleteFile(id)` in `src/api/filesService.js` sends `DELETE /api/files/:id`.
2. **Backend:** `router.delete('/:id')` in `server/routes/files.js` checks ownership on the server:
   ```sql
   SELECT id, user_id, storage_path FROM files WHERE id = ? LIMIT 1;
   ```
   If `existing[0].user_id !== req.user.id`, it returns `403 Forbidden`. Otherwise it runs:
   ```sql
   DELETE FROM files WHERE id = ? AND user_id = ?;
   ```
   and deletes the file from `server/uploads/`.

---

## 5. Tables, Columns & Core Database Concepts

### Tables Summary
- **`users`**: Stores login credentials (`id`, `email`, `username`, `password_hash`, `reset_token_hash`, `reset_token_expires`, `created_at`). Exists so authentication works locally without Supabase Auth.
- **`profiles`**: Stores student academic details (`id`, `user_id`, `name`, `branch`, `year`, `bio`, `created_at`). Separated 1:1 from `users` so auth credentials stay isolated from editable profile info.
- **`locations`**: Lookup table of the 4 courses (`fee`, `opps`, `dbms`, `dis`). Prevents invalid course IDs via foreign key.
- **`files`**: Stores metadata for each uploaded resource (`id`, `user_id`, `location_id`, `name`, `size_bytes`, `storage_path`, `downloads`, `subject`, `file_type`, `created_at`).

### Key Concepts Explained (With Project Examples)
- **Primary Key (PK):** Uniquely identifies every row in a table. Example: `users.id` (`CHAR(36)` UUID) and `locations.id` (`fee`, `opps`, `dbms`, `dis`).
- **Foreign Key (FK):** Links a column in one table to the Primary Key of another table so invalid references cannot exist. Example: `files.user_id` references `users.id` (`ON DELETE CASCADE`) and `files.location_id` references `locations.id`.
- **JOINs:** Combine rows from multiple tables at query time. In `server/routes/files.js`, `files` does **not** store an `uploader` column. Instead, `GET /api/files` joins `files` with `users` and `profiles`:
  ```sql
  SELECT f.*, COALESCE(p.name, u.username, 'Anonymous') AS uploader
  FROM files f
  JOIN users u ON u.id = f.user_id
  LEFT JOIN profiles p ON p.user_id = f.user_id
  ```
  `LEFT JOIN profiles` ensures a file still appears even if a profile row is missing, falling back to `users.username`.
- **Normalization:** Removing duplicate/redundant data so there is a single source of truth. Originally, `files` had a text `uploader` column. If a student changed their name in `/profile`, old files still showed their old name and broke ownership checks. By removing `uploader` from `files` and joining on `files.user_id`, updating `profiles.name` updates the uploader name everywhere automatically.
- **Parameterized Queries:** Using `?` placeholders in `pool.execute(sql, [param1, param2])` instead of string concatenation. MySQL treats parameters strictly as data values, never executable SQL — completely preventing **SQL injection**.

---

## 6. Starting the Project From Zero on a New Computer

1. **Install prerequisites:**
   - Install **Node.js** (v18+ recommended; project tested on v26.13.0) and **MySQL Server 8.0**.
2. **Clone and install dependencies:**
   ```powershell
   git clone <your-repo-url>
   cd "FEE-II Project"
   npm install
   ```
3. **Configure environment variables:**
   - Copy `server/.env.example` to `server/.env`.
   - Set `DB_PASSWORD` to your local MySQL `root` password and `JWT_SECRET` to a long random string.
4. **Create and seed the MySQL database:**
   ```powershell
   mysql -h 127.0.0.1 -P 3306 -u root -p < database/schema.sql
   mysql -h 127.0.0.1 -P 3306 -u root -p < database/seed.sql
   ```
5. **Start both backend and frontend:**
   ```powershell
   npm run dev:all
   ```
6. Open **http://localhost:2100** in your browser.

---

## 7. Viewing Data in MySQL Workbench or Command Line

### Command Line (`mysql`)
```sql
USE campus_vault;
SHOW TABLES;
SELECT id, email, username, created_at FROM users;
SELECT user_id, name, branch, year FROM profiles;
SELECT id, user_id, location_id, name, downloads, size_bytes FROM files;
```

### MySQL Workbench
1. Open MySQL Workbench and connect to your local `127.0.0.1:3306` (`root`) connection.
2. Under **Schemas**, expand **`campus_vault`** → **Tables**.
3. Right-click any table (`users`, `profiles`, `locations`, `files`) → **Select Rows - Limit 1000**.

---

## 8. Common Errors and Fixes

| Error | Cause | Fix |
|---|---|---|
| `ERROR 1045: Access denied for user 'root'@'localhost'` | Wrong or missing `DB_PASSWORD` in `server/.env` | Set the exact MySQL password in `server/.env` and restart `npm run dev:all`. |
| `ECONNREFUSED 127.0.0.1:3306` | MySQL Server 8.0 service is stopped | Start the `MySQL80` Windows service (`services.msc` or `net start MySQL80`). |
| `Missing JWT_SECRET in server/.env` | `JWT_SECRET` is empty or `server/.env` doesn't exist | Copy `server/.env.example` to `server/.env` and set `JWT_SECRET`. |
| `403 You do not have permission...` | Trying to edit/delete another user's file | Expected security behavior — only the file's owner (`user_id`) can edit or delete it. |
| `File size must not exceed 25 MB.` | Uploaded file is larger than 25 MB | Upload a file ≤ 25 MB (enforced by both client validator and `multer`). |

---

## 9. Likely Viva Questions & Short Answers

1. **Why couldn't React connect to MySQL directly?**
   Browsers cannot open raw TCP connections to MySQL, and putting DB credentials in frontend JS would expose your database password to every user. Express acts as a secure middleman.
2. **How are passwords stored safely?**
   Passwords are never stored in plain text. `server/routes/auth.js` hashes them with `bcrypt` (10 salt rounds) and verifies logins with `bcrypt.compare`.
3. **How do you prevent SQL injection?**
   Every query uses `mysql2/promise` `pool.execute(sql, [params])` with `?` placeholders so user input is never concatenated into SQL strings.
4. **How do you know who owns a file when someone edits or deletes it?**
   Every `files` row stores `user_id`. On `PATCH` and `DELETE`, the backend reads `req.user.id` from the verified JWT and checks `file.user_id === req.user.id` before allowing the change.
5. **Why is there no `uploader` column in `files`?**
   To keep the database normalized (3NF). Storing the uploader's name in `files` would duplicate `profiles.name` and become stale if the user edits their profile. Instead, we `JOIN` `files` with `users` and `profiles`.
6. **What happens if the database insert fails after a file is uploaded?**
   `POST /api/files` catches the DB error and deletes the file from `server/uploads/` so no orphan files are left on disk.
7. **How does the download counter stay accurate if two users download at once?**
   The backend runs `UPDATE files SET downloads = downloads + 1 WHERE id = ?` atomically in MySQL instead of computing `downloads + 1` in JavaScript.
