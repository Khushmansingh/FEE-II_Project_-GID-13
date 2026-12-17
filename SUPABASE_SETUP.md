# Campus Vault — Supabase Audit & SQL Setup Guide

This document summarizes what is **already working** on your Supabase project (`https://wfweelatizuskdvbmlqi.supabase.co`) and the **exact SQL queries** to run in the **Supabase SQL Editor** for full schema parity and hosted deployment.

---

## 1. Current Live Supabase Status (Verified)

### Already Working
- **Tables present (`200 OK`):**
  - `public.files` (`id`, `name`, `size_bytes`, `location_id`, `storage_path`, `created_at`, `downloads`, `subject`, `uploader`, `file_type`)
  - `public.profiles` (`id`, `name`, `email`, `branch`, `year`, `bio`, `created_at`)
  - `public.locations` (seeded with `fee`, `opps`, `dbms`, `dis`)
- **Storage bucket present (`200 OK`):**
  - `vault_files`
- **Demo Admin Account:**
  - `admin@campusvolt.com` already exists in Supabase Auth & `public.profiles`.

### How the Current Backend Works Today (Without Extra SQL)
Because the columns below are not yet in Postgres, the Express API ([server/supabase.js](server/supabase.js)) currently stores:
- **User roles & bans** (`role`, `is_banned`, `ban_reason`, `banned_at`) in **Supabase Auth `app_metadata`** via `/auth/v1/admin/users`.
- **File ownership & visibility** (`user_id`, `status`, `moderation_note`) in `vault_files/_system/file_moderation.json`.

This means **the app already works end-to-end right now**, even before running the SQL below.

---

## 2. SQL Queries to Run in Supabase SQL Editor

Run the following SQL in **Supabase Dashboard → SQL Editor** so your Postgres tables natively store roles, bans, ownership, and visibility statuses (recommended for hosted production):

### A. Add Role & Ban Columns to `public.profiles`
```sql
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS role TEXT NOT NULL DEFAULT 'student'
    CHECK (role IN ('student', 'admin')),
  ADD COLUMN IF NOT EXISTS is_banned BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS ban_reason TEXT NULL,
  ADD COLUMN IF NOT EXISTS banned_at TIMESTAMPTZ NULL;

-- Ensure the demo admin account has admin role
UPDATE public.profiles
SET role = 'admin'
WHERE lower(email) = 'admin@campusvolt.com';
```

### B. Add Ownership, Visibility Status & Moderation Note to `public.files`
```sql
ALTER TABLE public.files
  ADD COLUMN IF NOT EXISTS user_id UUID NULL REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'published'
    CHECK (status IN ('pending', 'published', 'under_investigation', 'hidden')),
  ADD COLUMN IF NOT EXISTS moderation_note TEXT NULL;

CREATE INDEX IF NOT EXISTS idx_files_status ON public.files(status);
CREATE INDEX IF NOT EXISTS idx_files_user_id ON public.files(user_id);
CREATE INDEX IF NOT EXISTS idx_files_location_id ON public.files(location_id);
```

### C. Ensure `public.locations` Has All Course Categories
```sql
INSERT INTO public.locations (id, name)
VALUES
  ('fee', 'FEE-II'),
  ('opps', 'OPPS'),
  ('dbms', 'DBMS'),
  ('dis', 'Discr')
ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name;
```

### D. Row Level Security (RLS) Policies (If Accessing Supabase Directly from Client)
> Note: The Express backend uses `SUPABASE_SERVICE_ROLE_KEY` (which bypasses RLS). Add these policies if you also allow direct browser queries with `VITE_SUPABASE_ANON_KEY`:

```sql
ALTER TABLE public.files ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.locations ENABLE ROW LEVEL SECURITY;

-- Locations: readable by any authenticated user
DROP POLICY IF EXISTS "Locations readable by authenticated" ON public.locations;
CREATE POLICY "Locations readable by authenticated"
  ON public.locations FOR SELECT
  TO authenticated
  USING (true);

-- Profiles: users can read/update their own profile; admins can read/update all
DROP POLICY IF EXISTS "Profiles read own or admin" ON public.profiles;
CREATE POLICY "Profiles read own or admin"
  ON public.profiles FOR SELECT
  TO authenticated
  USING (
    auth.uid() = id
    OR EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role = 'admin')
  );

DROP POLICY IF EXISTS "Profiles update own" ON public.profiles;
CREATE POLICY "Profiles update own"
  ON public.profiles FOR UPDATE
  TO authenticated
  USING (auth.uid() = id);

-- Files: students see published files + their own; admins see all
DROP POLICY IF EXISTS "Files visible to students and admins" ON public.files;
CREATE POLICY "Files visible to students and admins"
  ON public.files FOR SELECT
  TO authenticated
  USING (
    status = 'published'
    OR user_id = auth.uid()
    OR EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role = 'admin')
  );

-- Files: non-banned authenticated users can insert
DROP POLICY IF EXISTS "Files insert by active users" ON public.files;
CREATE POLICY "Files insert by active users"
  ON public.files FOR INSERT
  TO authenticated
  WITH CHECK (
    NOT EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.is_banned = TRUE)
  );

-- Files: owner or admin can update/delete
DROP POLICY IF EXISTS "Files update by owner or admin" ON public.files;
CREATE POLICY "Files update by owner or admin"
  ON public.files FOR UPDATE
  TO authenticated
  USING (
    user_id = auth.uid()
    OR EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role = 'admin')
  );

DROP POLICY IF EXISTS "Files delete by owner or admin" ON public.files;
CREATE POLICY "Files delete by owner or admin"
  ON public.files FOR DELETE
  TO authenticated
  USING (
    user_id = auth.uid()
    OR EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role = 'admin')
  );
```

---

## 3. Verification Query

Run this after the queries above to confirm everything is ready:
```sql
SELECT column_name, data_type
FROM information_schema.columns
WHERE table_schema = 'public'
  AND table_name IN ('profiles', 'files', 'locations')
ORDER BY table_name, ordinal_position;
```

---

## 4. Hosted Deployment Environment Variables

When deploying the backend + frontend (e.g., Render / Railway / Vercel), ensure these environment variables are set:
- `SUPABASE_URL=https://wfweelatizuskdvbmlqi.supabase.co`
- `SUPABASE_SERVICE_ROLE_KEY=<your service_role key>` *(backend only — never expose to browser)*
- `JWT_SECRET=<your strong random secret>` *(backend only)*
- `VITE_SUPABASE_URL=https://wfweelatizuskdvbmlqi.supabase.co`
- `VITE_SUPABASE_ANON_KEY=<your anon key>`
- `PORT=4000`
