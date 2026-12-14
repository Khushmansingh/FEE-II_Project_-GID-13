# Campus Vault — Master Technical Documentation (`Concept.md`)

> **Purpose of this document:** This is the master knowledge base and technical blueprint for **Campus Vault** (`fee-ii-project`). Every technical statement, file path, symbol name, schema definition, and behavior documented below is derived directly from inspecting the repository source code, SQL schema, and configuration files.

---

## 1. Application Overview

### What It Is
**Campus Vault** is a single-page web application (SPA) built with **React 19**, **Vite 8**, **Tailwind CSS v4**, and **Supabase**. It functions as a peer-to-peer academic resource repository where students can authenticate, upload study materials, browse and search shared notes by course, download files, track personal contribution analytics, and manage their academic profiles.

### Problem It Solves
University students frequently share lecture slides, handwritten notes, past question papers, and revision guides across fragmented channels (chat groups, personal drives). Campus Vault centralizes these materials into a searchable, course-categorized repository with download tracking and personal contributor analytics.

### Primary Purpose & Intended Users
- **Primary Purpose:** Centralized uploading, categorization, discovery, downloading, and metadata management of academic study resources.
- **Intended Users:** University/college students (specifically tailored for **FEE-II Project (GID-13)** at **Chitkara University**, with default profile placeholders referencing Chitkara University and 3rd Year / Sem 3).

### Major Capabilities
1. **Authentication & Password Recovery:** Email/password sign-up (with username metadata), sign-in, password reset email dispatch, and in-app password update flow via Supabase Auth.
2. **Resource Upload:** Drag-and-drop or file-picker upload (up to 25 MB) with course category selection (`FEE-II`, `OPPS`, `DBMS`, `Discr`) and optional topic/chapter metadata, stored in Supabase Storage (`vault_files` bucket) and indexed in PostgreSQL (`files` table).
3. **Resource Discovery (Browse):** Debounced full-text client-side search (title, topic/subject, uploader), course category filter chips, sorting (Recent, Popular, A–Z, Size), and Grid/List (table) view modes.
4. **Resource Detail, Editing & Deletion:** Dedicated detail view (`/notes/:id`) with share-link copying, download tracking, owner-only metadata editing (`EditResourceModal`), and owner-only deletion (`ConfirmationModal`).
5. **Analytics Dashboard:** Personal KPI cards (Total Uploads, Total Downloads, Vault Storage), Recharts Bar Chart (uploads by course) and Donut/Pie Chart (storage distribution by course), and a recent uploads list.
6. **Student Profile Management:** Academic profile editor (`name`, `branch`, `year`, `bio`) persisted in the `profiles` table, plus a personal "My Uploads" tab.
7. **Theming & Notifications:** Persistent Light/Dark theme toggle (`ThemeContext` + `localStorage`) and non-blocking animated toast notifications (`ToastContext`).

### Technology Stack Summary
- **Frontend:** React `19.2.8`, React Router DOM `7.18.3`
- **Backend-as-a-Service (BaaS):** Supabase (`@supabase/supabase-js` `2.115.0`) — Auth, PostgREST PostgreSQL, Storage
- **Data Visualization:** Recharts `3.10.1`
- **Styling & Design System:** Tailwind CSS v4 (`@tailwindcss/postcss` `4.3.3`), CSS Custom Properties (`@theme` and `:root.dark` in `src/index.css`), Google Material Symbols Outlined, Plus Jakarta Sans font
- **Build & Lint Tooling:** Vite `8.2.2`, ESLint `10.9.0`

### Current Development Status
The application is a **working frontend SPA integrated with Supabase**. Core CRUD, authentication, analytics, and profile flows are implemented. However, several areas remain incomplete or carry technical debt (detailed in [Section 12: Current Implementation Status](#12-current-implementation-status)), including permissive RLS policies, missing SQL `DELETE` policies in `supabase_schema.sql`, string-based uploader ownership matching, hardcoded course categories, no automated test suite, and leftover legacy files from an earlier pre-Tailwind UI iteration.

---

## 2. Complete Project File Structure

```text
FEE-II Project/
├── .agent/                                  # AI agent skill markdown files (workspace metadata)
│   ├── SKILL.md
│   ├── SKILL (1).md
│   ├── SKILL (2).md
│   └── SKILL(3).md
├── designs/                                 # Stitch UI design exports & DESIGN.md specification
│   └── stitch_campus_vault_saas_dashboard/
│       ├── campus_vault/DESIGN.md
│       ├── campus_vault_authentication_simplified/{code.html, screen.png}
│       ├── campus_vault_browse_simplified/{code.html, screen.png}
│       ├── campus_vault_dashboard_simplified/{code.html, screen.png}
│       ├── campus_vault_upload_simplified/{code.html, screen.png}
│       └── professional_headshot_of_a_friendly_college_university_student_21_years_old/screen.png
├── public/
│   ├── favicon.svg                          # Browser tab icon
│   └── icons.svg                            # Static SVG icon asset
├── src/
│   ├── api/
│   │   ├── filesService.js                  # Supabase DB & Storage CRUD for resources + LOCATIONS constant
│   │   └── profileService.js                # Supabase DB queries/upserts for student profiles
│   ├── components/
│   │   ├── common/
│   │   │   ├── Button.jsx                   # Reusable button with variants, sizes, icon & loading state
│   │   │   ├── ConfirmationModal.jsx        # Destructive action confirmation dialog built on Modal
│   │   │   ├── Dropdown.jsx                 # Action dropdown menu with outside-click & ESC handling
│   │   │   ├── EmptyState.jsx               # Zero-data visual fallback with optional CTA button
│   │   │   ├── Input.jsx                    # Controlled input with label, icon, rightAction & error
│   │   │   ├── LoadingSpinner.jsx           # Centered or full-page spinning progress indicator
│   │   │   ├── Modal.jsx                    # Accessible dialog with backdrop, ESC & scroll lock
│   │   │   ├── Select.jsx                   # Styled native <select> with label & error display
│   │   │   └── Tabs.jsx                     # Accessible tablist switcher with optional count badges
│   │   ├── forms/
│   │   │   └── EditResourceModal.jsx        # Modal form to edit resource name, subject, and location
│   │   ├── layout/
│   │   │   ├── Header.jsx                   # Sticky top bar with upload CTA, theme toggle & user menu
│   │   │   ├── Layout.jsx                   # Main shell combining Sidebar, Header, <Outlet />, and footer
│   │   │   └── Sidebar.jsx                  # Fixed/responsive drawer navigation & sign-out panel
│   │   ├── Dashboard.css                    # [LEGACY/UNUSED] Old CSS for Dashboard
│   │   ├── Dashboard.jsx                    # Analytics dashboard page (/dashboard)
│   │   ├── Home.css                         # [LEGACY/UNUSED] Old CSS for Home
│   │   ├── Home.jsx                         # Upload Resource page (/upload)
│   │   ├── NotFound.jsx                     # 404 catch-all page (*)
│   │   ├── Profile.jsx                      # Student profile & personal uploads page (/profile)
│   │   └── ResourceDetail.jsx               # Single resource detail page (/notes/:id)
│   ├── context/
│   │   ├── AuthContext.jsx                  # Session, user, profile, and Supabase Auth actions
│   │   ├── ThemeContext.jsx                 # Light/Dark mode state persisted in localStorage
│   │   └── ToastContext.jsx                 # Global animated toast notification queue & renderer
│   ├── hooks/
│   │   └── useDebounce.js                   # Generic debounced value hook
│   ├── utils/
│   │   ├── formatters.js                    # formatBytes, formatDate, getFileExtension
│   │   └── validators.js                    # Form & file upload validation functions
│   ├── App.css                              # [LEGACY/EMPTY] Empty stylesheet imported by App.jsx
│   ├── App.jsx                              # Root providers, auth/recovery gate, and React Router routes
│   ├── Auth.jsx                             # Sign In / Create Account / Forgot Password portal
│   ├── Browse.css                           # [LEGACY/UNUSED] Old CSS for Browse
│   ├── Browse.jsx                           # Active Browse Notes page (/browse)
│   ├── index.css                            # Tailwind v4 @import, @theme design tokens, .dark overrides
│   ├── Layout.jsx                           # [LEGACY/SHIM] 1-line re-export of components/layout/Layout
│   ├── Login.jsx                            # [LEGACY/UNUSED] Pre-refactor login component
│   ├── main.jsx                             # React DOM root mount
│   ├── Nav.css                              # [LEGACY/UNUSED] Old CSS for Nav
│   ├── Nav.jsx                              # [LEGACY/UNUSED] Pre-refactor top navbar using lucide-react
│   ├── SignUp.jsx                           # [LEGACY/UNUSED] Pre-refactor sign-up component
│   ├── supabaseClient.js                    # Supabase JS client initialization with env fallback
│   └── UpdatePassword.jsx                   # Password reset completion form
├── .gitignore                               # Ignores node_modules, dist, .env, logs, IDE files
├── eslint.config.js                         # ESLint 10 flat config for JS/JSX + React Hooks/Refresh
├── index.html                               # HTML shell loading Google Fonts & Material Symbols
├── package.json                             # Dependencies and npm scripts (dev, build, lint, preview)
├── package-lock.json                        # Locked dependency tree
├── postcss.config.js                        # PostCSS config enabling @tailwindcss/postcss & autoprefixer
├── README.md                                # Project overview & quickstart
├── supabase_schema.sql                      # PostgreSQL tables, RLS policies, and storage bucket SQL
├── tailwind.config.js                       # Tailwind theme configuration (Stitch palette & typography)
└── vite.config.js                           # Vite config (React plugin, dev server on port 2100)
```

---

## 3. Complete Feature Documentation

### 3.1 Authentication & Password Recovery
- **What it does:** Allows students to sign in, create a new account (with username, email, and password), request a password-reset email, and set a new password when returning from a recovery link.
- **Why it exists:** Protects workspace routes behind a Supabase Auth session and associates uploaded resources and profiles with an authenticated student identity.
- **Files Involved:** `src/context/AuthContext.jsx`, `src/Auth.jsx`, `src/UpdatePassword.jsx`, `src/App.jsx`, `src/utils/validators.js`, `src/supabaseClient.js`.
- **How it works internally:**
  1. `AuthProvider` initializes by calling `supabase.auth.getSession()` and subscribing to `supabase.auth.onAuthStateChange()`.
  2. If `window.location.hash` contains `type=recovery` on mount, or `onAuthStateChange` emits `'PASSWORD_RECOVERY'`, `isRecoveringPassword` becomes `true`, causing `AppContent` to render `<UpdatePassword />`.
  3. Whenever a session exists with `user.email`, `AuthProvider` fetches the corresponding row from `profiles` via `profileService.getProfile(email)`.
  4. `Auth.jsx` validates inputs using `validateEmail`, `validatePassword(password, isSignUp)`, and `validateUsername` before calling `signIn`, `signUp`, or `resetPassword`.
- **Dependencies:** All authenticated routes (`Dashboard`, `Browse`, `Home`, `ResourceDetail`, `Profile`) depend on `useAuth()` for `user` and `profile`.

### 3.2 Resource Upload
- **What it does:** Lets authenticated users upload a document (up to 25 MB) via drag-and-drop or file picker, assign it to one of the 4 course categories (`LOCATIONS`), and attach an optional topic/chapter name.
- **Files Involved:** `src/components/Home.jsx`, `src/api/filesService.js`, `src/utils/validators.js`, `src/utils/formatters.js`.
- **Accepted File Types (UI `<input accept>`):** `.pdf,.docx,.doc,.pptx,.ppt,.txt,.png,.jpg,.jpeg`. *(Note: `validateFileUpload` only enforces presence and the 25 MB size limit; it does not enforce MIME/extension on drop).*
- **Internal Flow:**
  1. User drops or selects a file → `validateFileUpload` checks `file` existence and `file.size <= 25 * 1024 * 1024`.
  2. On submit, `Home.jsx` validates `file` and `selectedLocation` (`validateRequired`).
  3. Computes `uploaderName = profile?.name || user?.user_metadata?.username || user?.email || 'Anonymous'`.
  4. Calls `filesService.uploadFile(...)`:
     - Sanitizes filename (`file.name.replace(/[^a-zA-Z0-9._-]/g, '_')`) and prepends timestamp + random string under `${locationId}/`.
     - Uploads binary to Supabase Storage bucket `vault_files`.
     - Inserts metadata row into `files` table.
     - **Rollback:** If the database insert fails, `filesService.uploadFile` removes the already-uploaded object from `vault_files` and rethrows the error.
  5. Navigates to `/notes/${uploadedFile.id}` (or `/browse` if no ID returned).

### 3.3 Browse, Search, Filter, Sort & View Modes
- **What it does:** Displays all shared resources from the `files` table with live debounced search, course category filtering, 4 sort modes, and Grid vs. List (table) views.
- **Files Involved:** `src/Browse.jsx`, `src/api/filesService.js`, `src/hooks/useDebounce.js`, `src/components/forms/EditResourceModal.jsx`, `src/components/common/ConfirmationModal.jsx`.
- **Internal Flow:**
  1. On mount, `Browse` calls `filesService.fetchFiles()`, which fetches all rows from `files` ordered by `created_at DESC` and maps DB columns (`name` → `title`, `location_id` → `location`, `created_at` → `date`, `file_type` → `type`).
  2. Search input `query` is debounced by `250ms` via `useDebounce(query, 250)`.
  3. `filteredNotes` (`useMemo`) filters by case-insensitive substring match on `title`, `subject`, or `uploader`, and by `locationFilter` (`'all'` or `loc.id`).
  4. Sorts in-memory by `recent` (date desc), `popular` (downloads desc), `az` (`localeCompare`), or `size` (`size_bytes` desc).
  5. **Grid View:** Shows Edit icon button (`setEditingNote`) if `isOwner`. **List View:** Shows Delete button (`setDeletingNote`) if `isOwner`. Both views have View/Details links and a Download button.

### 3.4 Resource Detail, Download, Edit & Delete
- **What it does:** Shows full metadata for a single resource (`/notes/:id`), allows any user to download it or copy the share URL, and allows the owner to edit metadata or permanently delete it.
- **Files Involved:** `src/components/ResourceDetail.jsx`, `src/api/filesService.js`, `src/components/forms/EditResourceModal.jsx`, `src/components/common/ConfirmationModal.jsx`.
- **Download Mechanism (`filesService.downloadFile`):**
  1. Downloads file `Blob` from `supabase.storage.from('vault_files').download(note.storage_path)`.
  2. Creates an object URL (`URL.createObjectURL(data)`), appends a temporary `<a download={note.title}>` element, clicks it, removes it, and revokes the URL.
  3. Increments `downloads` in the `files` table (`(note.downloads || 0) + 1`) and updates local React state.
- **Edit Mechanism (`EditResourceModal`):**
  - Validates `title` (`validateRequired`), calls `filesService.updateFile(note.id, { name, subject, location_id })`, triggers `onSuccess(updated)` callback to patch parent state, and closes modal.
- **Delete Mechanism (`filesService.deleteFile`):**
  - Removes object from `vault_files` bucket (if `storagePath` is truthy), then deletes the row from `files` table by `id`.

### 3.5 Analytics Dashboard
- **What it does:** Displays personal contribution metrics for the signed-in user: Total Uploads, Total Downloads, Vault Storage used, a Bar Chart of uploads per course, a Donut Chart of storage bytes per course, and the 5 most recent uploads with View and Delete actions.
- **Files Involved:** `src/components/Dashboard.jsx`, `src/api/filesService.js`, `recharts`.
- **Internal Flow:**
  - Fetches all files via `filesService.fetchFiles()`, then filters client-side where `file.uploader === username || file.uploader === email`.
  - Aggregates counts and `size_bytes` per `LOCATIONS` entry to build `barData` and `pieData` (filtering `value > 0` for the pie chart).

### 3.6 Student Profile & Personal Uploads
- **What it does:** Displays a hero header with the student's avatar initial, name, email, branch, and academic year, plus two tabs: **Academic Profile** (editable form) and **My Uploads** (list of the user's contributed files).
- **Files Involved:** `src/components/Profile.jsx`, `src/api/profileService.js`, `src/api/filesService.js`.
- **Internal Flow:**
  - Saving the profile calls `profileService.upsertProfile({ email, name, branch, year, bio })` using `onConflict: 'email'`, then calls `refreshProfile(user)` from `AuthContext` so `Sidebar` and `Header` reflect the updated name immediately.
  - Switching to the `uploads` tab triggers `filesService.fetchFiles()` and filters by `uploader === uname || uploader === email`.

### 3.7 Theme & Toast Systems
- **ThemeContext (`src/context/ThemeContext.jsx`):** Reads/writes `'theme'` (`'light'` | `'dark'`) in `localStorage` and toggles the `dark` class on `document.documentElement` (`<html>`), activating `:root.dark` CSS variable overrides in `src/index.css`.
- **ToastContext (`src/context/ToastContext.jsx`):** Manages an array of toast objects `{ id, message, type }` with auto-dismissal (default `4000ms`), rendered in a fixed bottom-right `aria-live="polite"` container.

---

## 4. Complete Function and Component Documentation

### 4.1 API Services

#### `filesService` (`src/api/filesService.js`)
Exports `LOCATIONS` (array of 4 course objects: `fee`, `opps`, `dbms`, `dis`) and `filesService`:

| Method | Parameters | Return Value | Internal Working & Error Handling |
|---|---|---|---|
| `fetchFiles()` | None | `Promise<Array<NormalizedNote>>` | Queries `files` ordered by `created_at DESC`. Throws on Supabase error. Normalizes fields (`name`→`title`, `location_id`→`location`, `created_at`→`date`, `file_type`→`type`). |
| `fetchFileById(id)` | `id: string` (UUID) | `Promise<NormalizedNote \| null>` | Queries `files` with `.eq('id', id).single()`. Throws on Supabase error; returns `null` if `!data`. |
| `uploadFile({ file, locationId, subject, uploader })` | `file: File`, `locationId: string`, `subject?: string`, `uploader?: string` | `Promise<DbFileRow>` | Uploads to `vault_files` at `${locationId}/${timestamp}_${rand}_${safeName}`, then inserts into `files`. Rolls back storage object if DB insert fails. |
| `updateFile(id, { name, subject, location_id })` | `id: string`, partial metadata object | `Promise<DbFileRow>` | Builds `updates` for defined keys, updates `files` where `id = id`, returns `.single()`. Throws on error. |
| `deleteFile(id, storagePath)` | `id: string`, `storagePath?: string` | `Promise<true>` | Removes `storagePath` from `vault_files` (if provided), then deletes row from `files` where `id = id`. Throws on DB error. |
| `downloadFile(note)` | `note: NormalizedNote` | `Promise<number>` | Downloads Blob from `vault_files`, triggers browser download via temporary `<a>` + `URL.createObjectURL`, updates `downloads` count in `files`, returns `newDownloads`. |

#### `profileService` (`src/api/profileService.js`)

| Method | Parameters | Return Value | Internal Working & Error Handling |
|---|---|---|---|
| `getProfile(email)` | `email: string` | `Promise<ProfileRow \| null>` | Returns `null` if `!email`. Queries `profiles` where `email = email` using `.maybeSingle()`. Logs warning and returns `null` on error. |
| `upsertProfile({ email, name, branch, year, bio })` | Object with `email` and optional profile fields | `Promise<ProfileRow>` | Applies fallback defaults (`name` from email prefix, CSE branch, 3rd Year Sem 3, Chitkara bio) and upserts into `profiles` with `{ onConflict: 'email' }`. Throws on error. |

### 4.2 Contexts, Hooks & Utilities

- **`AuthProvider` / `useAuth()` (`src/context/AuthContext.jsx`):**
  - State: `session`, `user`, `profile`, `loading`, `isRecoveringPassword`.
  - Methods: `signIn(email, password)`, `signUp(email, password, username)`, `signOut()`, `resetPassword(email)`, `updatePassword(newPassword)`, `refreshProfile(currentUser)`.
  - Side effects: Subscribes to `supabase.auth.onAuthStateChange`; unsubscribes on unmount.
- **`ThemeProvider` / `useTheme()` (`src/context/ThemeContext.jsx`):**
  - State: `theme` (`'light' | 'dark'`). Returns `{ theme, toggleTheme, isDark }`.
  - Side effects: Mutates `document.documentElement.classList` and `localStorage['theme']`.
- **`ToastProvider` / `useToast()` (`src/context/ToastContext.jsx`):**
  - `useToast()` returns `{ success(msg, duration), error(msg, duration), info(msg, duration) }`.
  - Side effects: Schedules `setTimeout` to remove toast after `durationMs` (default `4000`).
- **`useDebounce(value, delayMs = 300)` (`src/hooks/useDebounce.js`):**
  - Returns debounced `value` after `delayMs` using `useEffect` + `setTimeout` cleanup. Called in `src/Browse.jsx` with `delayMs = 250`.
- **Formatters (`src/utils/formatters.js`):**
  - `formatBytes(bytes)`: Converts numeric bytes to `'0 B'`, `'KB'`, `'MB'`, `'GB'`, `'TB'` (1 decimal).
  - `formatDate(isoString)`: Formats ISO string with `toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' })`; returns `'Unknown date'` or `'Invalid date'` on missing/invalid input.
  - `getFileExtension(filename)`: Returns uppercase extension or `'FILE'`. *(Currently unused in active components).*
- **Validators (`src/utils/validators.js`):**
  - `validateEmail(email)`: Checks non-empty and `/^[^\s@]+@[^\s@]+\.[^\s@]+$/`.
  - `validatePassword(password, isSignUp = false)`: Requires `>= 6` chars, or `>= 8` chars when `isSignUp` is `true`.
  - `validateUsername(username)`: Requires `>= 3` chars matching `/^[a-zA-Z0-9_.-]+$/`.
  - `validateFileUpload(file)`: Requires truthy `file` and `file.size <= 25 * 1024 * 1024`.
  - `validateRequired(value, fieldName = 'This field')`: Checks non-empty (trimmed if string).
  - All validators return `''` (empty string) when valid, or an error message string when invalid.

### 4.3 Common & Layout Components

| Component | File | Props | Behavior & Notes |
|---|---|---|---|
| `Button` | `src/components/common/Button.jsx` | `children`, `type`, `variant` (`primary\|secondary\|outline\|ghost\|danger`), `size` (`sm\|md\|lg`), `isLoading`, `disabled`, `icon`, `className`, `onClick` | Shows spinning `progress_activity` icon + `"Processing..."` when `isLoading` is true; disables button when `disabled \|\| isLoading`. |
| `Input` | `src/components/common/Input.jsx` | `id`, `label`, `type`, `value`, `onChange`, `placeholder`, `error`, `helperText`, `icon`, `rightAction`, `required`, `disabled`, `className` | Controlled input with left Material icon, optional right action slot (e.g., password visibility toggle), and `aria-invalid` / `role="alert"` error rendering. |
| `Select` | `src/components/common/Select.jsx` | `id`, `label`, `value`, `onChange`, `options` (`{ id/value, name/label }`), `error`, `helperText`, `required`, `disabled`, `placeholder`, `className` | Styled native `<select>` with `expand_more` icon and validation feedback. |
| `Modal` | `src/components/common/Modal.jsx` | `isOpen`, `onClose`, `title`, `description`, `children`, `maxWidth` | Accessible dialog (`role="dialog"`, `aria-modal="true"`). Locks `document.body.style.overflow = 'hidden'`, closes on `Escape` key or backdrop click. |
| `ConfirmationModal` | `src/components/common/ConfirmationModal.jsx` | `isOpen`, `onClose`, `onConfirm`, `title`, `message`, `confirmText`, `cancelText`, `isConfirming`, `variant` | Wraps `Modal` with a warning icon and Cancel/Confirm `Button` pair. |
| `Dropdown` | `src/components/common/Dropdown.jsx` | `trigger`, `items` (`{ id, label, icon, onClick, danger, disabled, divider }`), `align` (`left\|right`), `className` | Toggles menu on trigger click; closes on outside `mousedown`, `Escape` key, or item click. |
| `Tabs` | `src/components/common/Tabs.jsx` | `tabs` (`{ id, label, icon, count }`), `activeTab`, `onTabChange`, `className` | Renders `role="tablist"` with `role="tab"` buttons and optional count pill. |
| `EmptyState` | `src/components/common/EmptyState.jsx` | `icon`, `title`, `description`, `actionLabel`, `onAction`, `actionIcon`, `className` | Centered zero-data placeholder with optional CTA `Button`. |
| `LoadingSpinner` | `src/components/common/LoadingSpinner.jsx` | `message`, `size` (`sm\|md\|lg`), `fullPage`, `className` | Spinning Material icon with message; `fullPage` wraps in `min-h-[60vh]`. |
| `Layout` | `src/components/layout/Layout.jsx` | None | Manages `sidebarOpen` state; renders `Sidebar`, `Header`, `<Outlet />`, and footer. |
| `Sidebar` | `src/components/layout/Sidebar.jsx` | `isOpen`, `onClose` | Fixed `w-72` sidebar on desktop (`lg:`), slide-over drawer on mobile. Renders `NavLink` items (`/dashboard`, `/browse`, `/upload`, `/profile`) and Sign Out button. |
| `Header` | `src/components/layout/Header.jsx` | `onMenuClick` | Sticky top header with mobile hamburger, `/upload` CTA link, theme toggle button, and `Dropdown` user menu. |
| `EditResourceModal` | `src/components/forms/EditResourceModal.jsx` | `isOpen`, `onClose`, `note`, `onSuccess` | Modal form editing `title` (`name`), `subject`, and `locationId` (`location_id`) via `filesService.updateFile`. |

---

## 5. Application Architecture and Data Flow

Campus Vault is a **client-rendered React SPA** that communicates directly with **Supabase** (PostgREST, GoTrue Auth, and Storage) using the browser-side `@supabase/supabase-js` SDK. There is no custom Node/Express backend server.

```mermaid
flowchart TB
    User["Student Browser"] --> ReactApp["React 19 SPA (Vite)"]

    subgraph Providers["Context Layer (src/App.jsx)"]
        Theme["ThemeContext (localStorage + .dark class)"]
        Toast["ToastContext (Notification Queue)"]
        Auth["AuthContext (Session, User, Profile)"]
    end

    ReactApp --> Providers
    Providers --> Gate{"Auth & Recovery Gate (AppContent)"}

    Gate -->|"isRecoveringPassword"| UpdatePwd["UpdatePassword.jsx"]
    Gate -->|"!session"| AuthPage["Auth.jsx (Sign In / Sign Up / Reset)"]
    Gate -->|"session active"| Router["BrowserRouter + Layout"]

    subgraph Pages["Authenticated Routes"]
        Dash["Dashboard.jsx (/dashboard)"]
        Browse["Browse.jsx (/browse)"]
        Upload["Home.jsx (/upload)"]
        Detail["ResourceDetail.jsx (/notes/:id)"]
        Prof["Profile.jsx (/profile)"]
    end

    Router --> Pages

    Pages --> Services["Service Layer (src/api/)"]
    Services --> FilesSvc["filesService.js"]
    Services --> ProfSvc["profileService.js"]

    FilesSvc -->|"PostgREST / Storage SDK"| Supa["Supabase Cloud (Auth + PostgreSQL + vault_files Bucket)"]
    ProfSvc -->|"PostgREST SDK"| Supa
    Auth -->|"GoTrue Auth SDK"| Supa
```

### State Management & Data Fetching
- **Global State:** Managed via React Context (`AuthContext`, `ThemeContext`, `ToastContext`).
- **Server State / Caching:** There is **no global query cache** (e.g., React Query/SWR). Each page (`Dashboard`, `Browse`, `ResourceDetail`, `Profile`) fetches fresh data from Supabase on mount (or tab switch) using `useEffect` with an `ignore` cleanup flag to prevent state updates on unmounted components, and updates local component state optimistically/after mutations.
- **Error Handling:** Service methods throw Supabase errors; page components catch them, log to `console.error`, and surface user-friendly messages via `toast.error(...)`.

---

## 6. Database Documentation

The PostgreSQL schema is defined in [`supabase_schema.sql`](supabase_schema.sql).

### Tables & Relationships

```mermaid
erDiagram
    locations ||--o{ files : "location_id -> id (ON DELETE CASCADE)"
    locations {
        TEXT id PK
        TEXT name "NOT NULL"
        TIMESTAMPTZ created_at "DEFAULT now() UTC"
    }
    files {
        UUID id PK "DEFAULT gen_random_uuid()"
        TEXT name "NOT NULL"
        BIGINT size_bytes "NOT NULL"
        TEXT location_id FK "NOT NULL"
        TEXT storage_path "NOT NULL"
        TIMESTAMPTZ created_at "DEFAULT now() UTC"
        BIGINT downloads "DEFAULT 0"
        TEXT subject
        TEXT uploader
        TEXT file_type
    }
    profiles {
        UUID id PK "DEFAULT gen_random_uuid()"
        TEXT name "NOT NULL"
        TEXT email UK "UNIQUE NOT NULL"
        TEXT branch
        TEXT year
        TEXT bio
        TIMESTAMPTZ created_at "DEFAULT now() UTC"
    }
```

### Seed Data (`locations`)
| `id` | `name` |
|---|---|
| `fee` | `FEE-II` |
| `opps` | `OPPS` |
| `dbms` | `DBMS` |
| `dis` | `Discr` |

### Storage Bucket
- **`vault_files`**: Created as a **public** bucket (`public = true`). Objects are stored at `${locationId}/${timestamp}_${random}_${sanitizedFilename}`.

### Row Level Security (RLS) Policies
RLS is enabled on `locations`, `files`, and `profiles`. All configured policies are currently **public/open**:
- `locations`: `SELECT` (`USING (true)`).
- `files`: `SELECT` (`USING (true)`), `INSERT` (`WITH CHECK (true)`), `UPDATE` (`USING (true)`).
- `profiles`: `SELECT` (`USING (true)`), `INSERT` (`WITH CHECK (true)`), `UPDATE` (`USING (true)`).
- `storage.objects`: `SELECT` and `INSERT` scoped to `bucket_id = 'vault_files'`.

> **Important Schema Gap:** `supabase_schema.sql` does **not** define `DELETE` policies for `files` or `storage.objects`. Unless `DELETE` policies are configured manually in the Supabase dashboard, `filesService.deleteFile` may be blocked by RLS in production.

---

## 7. API and External Integrations

There are no custom REST/GraphQL endpoints in this repository. All backend operations are executed via `@supabase/supabase-js` (`supabase` instance in `src/supabaseClient.js`):
- **Supabase Auth (`supabase.auth`):** `getSession`, `onAuthStateChange`, `signInWithPassword`, `signUp`, `signOut`, `resetPasswordForEmail`, `updateUser`.
- **Supabase PostgREST (`supabase.from(...)`):** CRUD on `files` and `profiles`.
- **Supabase Storage (`supabase.storage.from('vault_files')`):** `upload`, `download`, `remove`.
- **Google Fonts CDN (`index.html` & `src/index.css`):** Loads `Plus Jakarta Sans`, `Outfit`, `Inter`, and `Material Symbols Outlined`.

---

## 8. Configuration and Environment Variables

### Environment Variables
Loaded via `import.meta.env` in `src/supabaseClient.js`:

| Variable | Required | Description | Fallback Behavior |
|---|---|---|---|
| `VITE_SUPABASE_URL` | Yes | Supabase project URL (`https://<project-ref>.supabase.co`) | Falls back to `https://placeholder.supabase.co` with a `console.warn` |
| `VITE_SUPABASE_ANON_KEY` | Yes | Supabase public anonymous API key | Falls back to `'placeholder'` with a `console.warn` |

> Create a `.env` file in the project root (ignored by `.gitignore`). Never commit real keys.

### Configuration Files
- [`vite.config.js`](vite.config.js): Configures `@vitejs/plugin-react` and sets dev server port to `2100`.
- [`postcss.config.js`](postcss.config.js): Registers `@tailwindcss/postcss` and `autoprefixer`.
- [`tailwind.config.js`](tailwind.config.js): Defines `darkMode: "class"`, Stitch color tokens, spacing, border radii, and font families/sizes.
- [`src/index.css`](src/index.css): Imports Tailwind CSS v4 (`@import "tailwindcss";`), defines `@theme` tokens, configures `@custom-variant dark (&:is(.dark *));`, defines `:root.dark` color overrides, and hides WebKit scrollbars (`::-webkit-scrollbar { display: none; }`).
- [`eslint.config.js`](eslint.config.js): ESLint 10 flat config extending `@eslint/js`, `react-hooks`, and `react-refresh` (`dist` ignored).

---

## 9. Dependencies and Technology Stack

From [`package.json`](package.json):

### Runtime Dependencies
- **`@supabase/supabase-js` (`^2.115.0`)**: Client SDK for Supabase Auth, PostgreSQL queries, and Storage operations (`src/supabaseClient.js`, `src/context/AuthContext.jsx`, `src/api/*`).
- **`react` (`^19.2.8`) & `react-dom` (`^19.2.8`)**: Core UI library and DOM renderer (`src/main.jsx`).
- **`react-router-dom` (`^7.18.3`)**: Client-side routing, `<BrowserRouter>`, `<Routes>`, `<Route>`, `<Outlet>`, `<NavLink>`, `<Link>`, `useParams`, `useNavigate` (`src/App.jsx`, layout, and pages).
- **`recharts` (`^3.10.1`)**: Renders responsive `BarChart` and `PieChart` in `src/components/Dashboard.jsx`.
- **`lucide-react` (`^1.40.0`)**: Installed in `package.json`, currently imported **only** in the unused legacy `src/Nav.jsx` (active UI uses Google Material Symbols Outlined).

### Dev Dependencies
- **`vite` (`^8.2.2`) & `@vitejs/plugin-react` (`^6.1.0`)**: Dev server (port `2100`) and production bundler.
- **`tailwindcss` (`^4.3.3`), `@tailwindcss/postcss` (`^4.3.3`), `autoprefixer` (`^10.6.1`)**: Utility-first CSS compilation.
- **`eslint` (`^10.9.0`), `@eslint/js`, `eslint-plugin-react-hooks`, `eslint-plugin-react-refresh`, `globals`**: Linting and React Fast Refresh rules.

### NPM Scripts
- `npm run dev` — Starts Vite dev server on `http://localhost:2100`.
- `npm run build` — Bundles production assets to `dist/`.
- `npm run lint` — Runs ESLint across the repository.
- `npm run preview` — Previews the built `dist/` bundle locally.

---

## 10. Complete User Workflows

### Workflow 1: First-Time Sign Up & Profile Setup
1. User opens the app → `AuthProvider` runs `supabase.auth.getSession()` → `session` is `null` → `AppContent` renders `<Auth />`.
2. User switches tab to **Create Account**, enters `username`, `email`, and `password` (≥ 8 chars), and submits.
3. `Auth.jsx` validates inputs and calls `signUp(email, password, username)` → Supabase creates user with `user_metadata.username`.
4. Once authenticated (`session` becomes truthy), `AppContent` mounts `BrowserRouter` and redirects `/` → `/dashboard`.
5. User navigates to `/profile`, edits `name`, `branch`, `year`, `bio`, and clicks **Save Profile** → `profileService.upsertProfile` writes to `profiles` and `refreshProfile` updates `AuthContext`.

### Workflow 2: Uploading & Viewing a Resource
1. User navigates to `/upload` (`Home.jsx`) via Sidebar or Header button.
2. User drops a file (≤ 25 MB) into the drop zone, selects a course (`LOCATIONS`), optionally enters a topic/chapter name, and submits.
3. `filesService.uploadFile` uploads binary to `vault_files/${locationId}/...` and inserts a row into `files` with `uploader` set to `profile?.name || user?.user_metadata?.username || user?.email || 'Anonymous'`.
4. App navigates to `/notes/:id` (`ResourceDetail.jsx`), which fetches the record via `filesService.fetchFileById(id)` and renders metadata + Share/Edit/Delete/Download actions.

### Workflow 3: Browsing, Filtering & Downloading
1. User navigates to `/browse` (`Browse.jsx`).
2. `Browse` fetches all files via `filesService.fetchFiles()`.
3. User types in the search bar (debounced 250 ms), clicks a course filter chip, chooses a sort order, or toggles Grid/List view.
4. User clicks **Download** → `filesService.downloadFile(note)` downloads the blob from `vault_files`, triggers a browser save, increments `downloads` in `files`, and updates UI state.

---

## 11. Current Implementation Status

### Fully Implemented
- Email/password authentication, sign-up, password reset email, and in-app password recovery (`AuthContext.jsx`, `Auth.jsx`, `UpdatePassword.jsx`).
- Resource upload with drag-and-drop, 25 MB validation, and storage-upload rollback on DB failure (`Home.jsx`, `filesService.js`).
- Resource browsing with debounced search, category filters, sorting, Grid/List views (`Browse.jsx`).
- Resource detail page with share-link copy, download + counter increment, edit modal, and delete confirmation (`ResourceDetail.jsx`, `EditResourceModal.jsx`, `ConfirmationModal.jsx`).
- Personal analytics dashboard with KPI cards, Recharts Bar/Pie charts, and recent uploads (`Dashboard.jsx`).
- Student academic profile CRUD and personal uploads list (`Profile.jsx`, `profileService.js`).
- Persistent Light/Dark theme and animated Toast system (`ThemeContext.jsx`, `ToastContext.jsx`).

### Known Bugs, Gaps & Technical Debt
1. **String-Based Ownership Matching:** `files` has no `user_id` column. Ownership (`isOwner` in `Browse.jsx` and `ResourceDetail.jsx`) and personal filtering (`Dashboard.jsx`, `Profile.jsx`) compare `file.uploader` against `profile?.name || user?.user_metadata?.username || user?.email`. Changing `profile.name` in `Profile.jsx` orphans previously uploaded files from ownership checks and personal stats.
2. **Missing `DELETE` RLS Policies in `supabase_schema.sql`:** `files` and `storage.objects` have `SELECT`/`INSERT`/`UPDATE` policies in `supabase_schema.sql`, but no `DELETE` policy.
3. **Permissive Public RLS Policies:** All `files` and `profiles` policies use `USING (true)` / `WITH CHECK (true)` instead of `auth.uid()` checks.
4. **Hardcoded `LOCATIONS`:** `LOCATIONS` in `src/api/filesService.js` is hardcoded rather than queried from the `locations` table.
5. **Full Page Reload on EmptyState CTAs:** `Dashboard.jsx` (L337), `Browse.jsx` (L242), and `Profile.jsx` (L247) use `window.location.href = '/upload'` instead of React Router's `navigate('/upload')`.
6. **Non-Atomic Download Counter:** `filesService.downloadFile` computes `(note.downloads || 0) + 1` on the client, which is susceptible to race conditions under concurrent downloads.
7. **Legacy / Unused Files Present:** `src/Login.jsx`, `src/SignUp.jsx`, `src/Nav.jsx`, `src/Layout.jsx`, `src/App.css`, `src/Browse.css`, `src/Nav.css`, `src/components/Dashboard.css`, and `src/components/Home.css` are not used by the active application.
8. **No Automated Tests:** No unit, integration, or E2E test suite exists in the repository.

---

## 12. Development and Maintenance Guide

### Setup & Running Locally
```bash
# 1. Install dependencies
npm install

# 2. Configure environment variables in .env (project root)
# VITE_SUPABASE_URL=https://your-project.supabase.co
# VITE_SUPABASE_ANON_KEY=your-anon-key

# 3. Initialize database in Supabase SQL Editor using supabase_schema.sql
# (Also add DELETE policies on `files` and `storage.objects` if RLS is active)

# 4. Start development server (runs on http://localhost:2100)
npm run dev
```

### Build & Lint
```bash
npm run lint     # Run ESLint checks
npm run build    # Build production bundle to dist/
npm run preview  # Preview production build
```

### Adding a New Page / Route
1. Create the page component in `src/components/`.
2. Register a `<Route>` inside the `<Route path="/" element={<Layout />}>` block in `src/App.jsx`.
3. Optionally add a navigation entry to `navItems` in `src/components/layout/Sidebar.jsx`.

### Adding a New Course Category
Because `LOCATIONS` is currently hardcoded in `src/api/filesService.js` **and** mirrored as rows in the `locations` PostgreSQL table (`supabase_schema.sql`), you must update **both** `LOCATIONS` in `src/api/filesService.js` and insert the matching row into `locations` in Supabase (due to the foreign key constraint `files.location_id REFERENCES locations(id)`).

---

## 13. Critical Instructions for Future AI Agents

1. **Check Active vs. Legacy Files Before Editing:**
   - The active browse page is **`src/Browse.jsx`** (imported in `src/App.jsx`), **not** inside `src/components/`.
   - The active layout is **`src/components/layout/Layout.jsx`**, **not** `src/Layout.jsx` (which is only a re-export shim).
   - `src/Login.jsx`, `src/SignUp.jsx`, `src/Nav.jsx`, and all `.css` files except `src/index.css` are legacy and unused. Do not modify them expecting UI changes.
2. **Preserve Normalized Note Shape:** `filesService.fetchFiles()` and `fetchFileById()` map DB column `name` → `title`, `location_id` → `location`, `created_at` → `date`, and `file_type` → `type`. However, `filesService.updateFile()` returns raw DB columns (`name`, `subject`, `location_id`). Callers like `Browse.jsx` and `ResourceDetail.jsx` manually map those back in `onSuccess`. Keep this mapping consistent.
3. **Do Not Break Auth / Recovery Gate in `src/App.jsx`:** `BrowserRouter` is intentionally mounted only when `session` is truthy and `isRecoveringPassword` is false. Changing this order without adding route guards will expose authenticated routes to unauthenticated users.
4. **Respect Ownership Logic:** Until `files` is migrated to store `user_id` (UUID), `uploader` string matching (`profile?.name || user?.user_metadata?.username || user?.email`) is the sole mechanism controlling Edit/Delete visibility and Dashboard/Profile filtering.
5. **Preserve Styling Tokens:** Colors and dark mode rely on Tailwind v4 `@theme` variables and `:root.dark` overrides in `src/index.css`. Use semantic token classes (e.g., `bg-surface-container-lowest`, `text-on-surface`, `text-primary`) rather than hardcoded hex values so dark mode continues to work.
6. **Inspect Before Replacing:** Always read the target file and its callers (`filesService.js`, `AuthContext.jsx`, `App.jsx`) before refactoring, and run `npm run lint` and `npm run build` after any code change.
