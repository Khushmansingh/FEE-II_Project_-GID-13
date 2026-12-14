# Campus Vault — Master Technical Documentation (`Concept.md`)

> **Purpose of this document:** This is the master knowledge base and technical blueprint for **Campus Vault** (`fee-ii-project`). Every technical statement, file path, symbol name, schema definition, and behavior documented below is derived directly from inspecting the repository source code, SQL schema, and configuration files.

---

## 1. Application Overview

### What It Is
**Campus Vault** is a single-page web application (SPA) built with **React 19**, **Vite 8**, **Tailwind CSS v4**, and a **Node.js / Express + MySQL 8** backend. It functions as a peer-to-peer academic resource repository where students can authenticate, upload study materials, browse and search shared notes by course, download files, track personal contribution analytics, and manage their academic profiles.

### Problem It Solves
University students frequently share lecture slides, handwritten notes, past question papers, and revision guides across fragmented channels (chat groups, personal drives). Campus Vault centralizes these materials into a searchable, course-categorized repository with download tracking and personal contributor analytics.

### Primary Purpose & Intended Users
- **Primary Purpose:** Centralized uploading, categorization, discovery, downloading, and metadata management of academic study resources.
- **Intended Users:** University/college students (specifically tailored for **FEE-II Project (GID-13)** at **Chitkara University**, with default profile placeholders referencing Chitkara University and 3rd Year / Sem 3).

### Major Capabilities
1. **Authentication & Password Recovery:** Email/password sign-up (with username), sign-in, expiring password reset links (logged to the Express console for local dev), and in-app password update flow via `bcrypt` + JWT.
2. **Resource Upload:** Drag-and-drop or file-picker upload (up to 25 MB) with course category selection (`FEE-II`, `OPPS`, `DBMS`, `Discr`) and optional topic/chapter metadata, stored on disk in `server/uploads/` via `multer` and indexed in MySQL (`files` table).
3. **Resource Discovery (Browse):** Debounced full-text client-side search (title, topic/subject, uploader), course category filter chips, sorting (Recent, Popular, A–Z, Size), and Grid/List (table) view modes.
4. **Resource Detail, Editing & Deletion:** Dedicated detail view (`/notes/:id`) with share-link copying, download tracking, owner-only metadata editing (`EditResourceModal`), and owner-only deletion (`ConfirmationModal`).
5. **Analytics Dashboard:** Personal KPI cards (Total Uploads, Total Downloads, Vault Storage), Recharts Bar Chart (uploads by course) and Donut/Pie Chart (storage distribution by course), and a recent uploads list.
6. **Student Profile Management:** Academic profile editor (`name`, `branch`, `year`, `bio`) persisted in the `profiles` table, plus a personal "My Uploads" tab.
7. **Theming & Notifications:** Persistent Light/Dark theme toggle (`ThemeContext` + `localStorage`) and non-blocking animated toast notifications (`ToastContext`).

### Technology Stack Summary
- **Frontend:** React `19.2.8`, React Router DOM `7.18.3`
- **Backend & Database:** Node.js + Express REST API (`express` `^5.2.1`), `mysql2` (`^3.22.0`), `bcrypt` (`^6.0.0`), `jsonwebtoken` (`^9.0.3`), `multer` (`^2.1.1`), `dotenv` (`^17.4.2`) — MySQL 8 (`campus_vault`) + local disk storage (`server/uploads/`)
- **Data Visualization:** Recharts `3.10.1`
- **Styling & Design System:** Tailwind CSS v4 (`@tailwindcss/postcss` `4.3.3`), CSS Custom Properties (`@theme` and `:root.dark` in `src/index.css`), Google Material Symbols Outlined, Plus Jakarta Sans font
- **Build & Lint Tooling:** Vite `8.2.2`, ESLint `10.9.0`

### Current Development Status
The application is a **full-stack React SPA backed by an Express REST API and local MySQL 8 database**. Core authentication, CRUD, file uploads/downloads, owner-only `user_id` authorization, analytics, profile flows, and API integration tests (`server/tests/test_api.mjs`, `server/tests/test_phase4_vite.mjs`) are implemented.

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
├── database/
│   ├── schema.sql                           # MySQL 8 database & table definitions
│   ├── seed.sql                             # Default course locations (fee, opps, dbms, dis)
│   └── queries.sql                          # Every parameterized SQL query used by the app
├── server/
│   ├── server.js                            # Express REST API server on port 4000
│   ├── db.js                                # mysql2/promise connection pool
│   ├── dev.js                               # Starts both Express (:4000) and Vite (:2100)
│   ├── .env                                 # Local DB & JWT secrets (git-ignored)
│   ├── .env.example                         # Environment variable placeholders
│   ├── middleware/
│   │   └── auth.js                          # JWT Bearer verification middleware
│   ├── routes/
│   │   ├── auth.js                          # Auth & password reset endpoints
│   │   ├── files.js                         # File upload, CRUD, and download endpoints
│   │   └── profile.js                       # Student profile GET/PUT endpoints
│   ├── tests/
│   │   ├── test_api.mjs                     # Automated API integration test suite
│   │   └── test_phase4_vite.mjs             # Vite proxy & edge-case tests
│   └── uploads/                             # Uploaded files stored on local disk (git-ignored)
├── src/
│   ├── api/
│   │   ├── apiClient.js                     # JWT storage & /api/* fetch wrapper
│   │   ├── filesService.js                  # Express API CRUD & download calls + LOCATIONS
│   │   └── profileService.js                # Express API queries/upserts for student profiles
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
│   │   ├── AuthContext.jsx                  # Session, user, profile, and JWT auth actions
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
│   ├── main.jsx                             # React DOM root mount
│   ├── Nav.css                              # [LEGACY/UNUSED] Old CSS for Nav
│   └── UpdatePassword.jsx                   # Password reset completion form
├── .gitignore                               # Ignores node_modules, dist, .env, server/.env, server/uploads/
├── eslint.config.js                         # ESLint 10 flat config for JS/JSX + Node server files
├── index.html                               # HTML shell loading Google Fonts & Material Symbols
├── package.json                             # Dependencies and npm scripts (dev, server, dev:all, build, lint)
├── package-lock.json                        # Locked dependency tree
├── postcss.config.js                        # PostCSS config enabling @tailwindcss/postcss & autoprefixer
├── README.md                                # Project overview & quickstart
├── DATABASE_EXPLAINED.md                    # Student-friendly MySQL & backend guide
├── tailwind.config.js                       # Tailwind theme configuration (Stitch palette & typography)
└── vite.config.js                           # Vite config (port 2100 + /api proxy to :4000)
```

---

## 3. Complete Feature Documentation

### 3.1 Authentication & Password Recovery
- **What it does:** Allows students to sign in, create a new account (with username, email, and password), request a password-reset email, and set a new password when returning from a recovery link.
- **Why it exists:** Protects workspace routes behind a JWT session and associates uploaded resources and profiles with an authenticated `users.id`.
- **Files Involved:** `src/context/AuthContext.jsx`, `src/Auth.jsx`, `src/UpdatePassword.jsx`, `src/App.jsx`, `src/utils/validators.js`, `src/api/apiClient.js`, `server/routes/auth.js`.
- **How it works internally:**
  1. `AuthProvider` initializes by reading the JWT from `localStorage` (`campus_vault_token`) and calling `GET /api/auth/me`.
  2. If `window.location.search` contains `?reset_token=...` on mount, `isRecoveringPassword` becomes `true`, causing `AppContent` to render `<UpdatePassword />`.
  3. `/api/auth/me`, `/api/auth/signin`, and `/api/auth/signup` return both `user` and `profile` from MySQL.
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
     - Sends `multipart/form-data` to `POST /api/files` (`server/routes/files.js`).
     - Express (`multer`) sanitizes filename and saves binary to `server/uploads/` (25 MB limit), then inserts metadata into MySQL `files` table.
     - **Rollback:** If the MySQL insert fails, `server/routes/files.js` removes the saved file from `server/uploads/` and returns an error.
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
  1. Requests `GET /api/files/:id/download` with Bearer JWT; backend atomically runs `UPDATE files SET downloads = downloads + 1 WHERE id = ?` and streams the file from `server/uploads/`.
  2. Frontend creates an object URL (`URL.createObjectURL(blob)`), triggers `<a download={note.title}>`, and revokes the URL.
- **Edit Mechanism (`EditResourceModal`):**
  - Validates `title` (`validateRequired`), calls `filesService.updateFile(note.id, { name, subject, location_id })` (`PATCH /api/files/:id`), triggers `onSuccess(updated)` callback, and closes modal.
- **Delete Mechanism (`filesService.deleteFile`):**
  - Calls `DELETE /api/files/:id`; backend verifies `file.user_id === req.user.id`, deletes the row from MySQL `files`, and removes the file from `server/uploads/`.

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
| `fetchFiles()` | None | `Promise<Array<NormalizedNote>>` | Calls `GET /api/files` (joined with `users`/`profiles` for `uploader`). Normalizes fields (`name`→`title`, `location_id`→`location`, `created_at`→`date`, `file_type`→`type`). |
| `fetchFileById(id)` | `id: string` (UUID) | `Promise<NormalizedNote \| null>` | Calls `GET /api/files/:id`. Returns `null` if not found (`404`). |
| `uploadFile({ file, locationId, subject })` | `file: File`, `locationId: string`, `subject?: string` | `Promise<DbFileRow>` | Posts `FormData` to `POST /api/files` (`multer` saves to `server/uploads/`). Rolls back disk file if MySQL insert fails. |
| `updateFile(id, { name, subject, location_id })` | `id: string`, partial metadata object | `Promise<DbFileRow>` | Calls `PATCH /api/files/:id` (server enforces `user_id` ownership). |
| `deleteFile(id)` | `id: string` | `Promise<true>` | Calls `DELETE /api/files/:id` (server enforces `user_id` ownership, deletes MySQL row & disk file). |
| `downloadFile(note)` | `note: NormalizedNote` | `Promise<number>` | Fetches blob from `GET /api/files/:id/download` (atomic `downloads + 1` on server) and triggers browser save. |

#### `profileService` (`src/api/profileService.js`)

| Method | Parameters | Return Value | Internal Working & Error Handling |
|---|---|---|---|
| `getProfile(email)` | `email: string` | `Promise<ProfileRow \| null>` | Returns `null` if `!email`. Queries `profiles` where `email = email` using `.maybeSingle()`. Logs warning and returns `null` on error. |
| `upsertProfile({ email, name, branch, year, bio })` | Object with `email` and optional profile fields | `Promise<ProfileRow>` | Applies fallback defaults (`name` from email prefix, CSE branch, 3rd Year Sem 3, Chitkara bio) and upserts into `profiles` with `{ onConflict: 'email' }`. Throws on error. |

### 4.2 Contexts, Hooks & Utilities

- **`AuthProvider` / `useAuth()` (`src/context/AuthContext.jsx`):**
  - State: `session`, `user`, `profile`, `loading`, `isRecoveringPassword`.
  - Methods: `signIn(email, password)`, `signUp(email, password, username)`, `signOut()`, `resetPassword(email)`, `updatePassword(newPassword)`, `refreshProfile(currentUser)`.
  - Side effects: Reads/writes JWT in `localStorage['campus_vault_token']` and fetches `/api/auth/me` on mount.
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

Campus Vault is a **client-rendered React SPA** (Vite on port `2100`) that communicates with a local **Node.js / Express REST API** (port `4000`) via Vite's `/api` proxy. Express executes raw parameterized SQL queries against **MySQL 8** (`campus_vault`) and stores uploaded files in `server/uploads/`.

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

    FilesSvc -->|"HTTP /api/files"| Express["Express API (:4000)"]
    ProfSvc -->|"HTTP /api/profile"| Express
    Auth -->|"HTTP /api/auth"| Express
    Express -->|"mysql2/promise"| MySQL[("MySQL 8 (campus_vault)")]
    Express -->|"multer / fs"| Uploads["server/uploads/"]
```

### State Management & Data Fetching
- **Global State:** Managed via React Context (`AuthContext`, `ThemeContext`, `ToastContext`).
- **Server State / Caching:** There is **no global query cache** (e.g., React Query/SWR). Each page (`Dashboard`, `Browse`, `ResourceDetail`, `Profile`) fetches fresh data from `/api/*` on mount (or tab switch) using `useEffect` with an `ignore` cleanup flag to prevent state updates on unmounted components.
- **Error Handling:** Express returns JSON `{ error }` responses; `apiClient.js` throws `Error(payload.error)`, and page components catch them and show `toast.error(...)`.

---

## 6. Database Documentation

The MySQL 8 schema is defined in [`database/schema.sql`](database/schema.sql), seed data in [`database/seed.sql`](database/seed.sql), and all application queries in [`database/queries.sql`](database/queries.sql).

### Tables & Relationships

```mermaid
erDiagram
    users ||--|| profiles : "user_id -> id (ON DELETE CASCADE)"
    users ||--o{ files : "user_id -> id (ON DELETE CASCADE)"
    locations ||--o{ files : "location_id -> id (ON DELETE CASCADE)"
    users {
        CHAR_36 id PK
        VARCHAR_255 email UK "NOT NULL"
        VARCHAR_100 username "NOT NULL"
        VARCHAR_255 password_hash "NOT NULL"
        VARCHAR_64 reset_token_hash
        TIMESTAMP reset_token_expires
        TIMESTAMP created_at "DEFAULT CURRENT_TIMESTAMP"
    }
    locations {
        VARCHAR_50 id PK
        VARCHAR_100 name "NOT NULL"
        TIMESTAMP created_at "DEFAULT CURRENT_TIMESTAMP"
    }
    files {
        CHAR_36 id PK
        CHAR_36 user_id FK "NOT NULL"
        VARCHAR_50 location_id FK "NOT NULL"
        VARCHAR_255 name "NOT NULL"
        BIGINT size_bytes "NOT NULL"
        VARCHAR_500 storage_path "NOT NULL"
        BIGINT downloads "DEFAULT 0"
        VARCHAR_255 subject
        VARCHAR_50 file_type
        TIMESTAMP created_at "DEFAULT CURRENT_TIMESTAMP"
    }
    profiles {
        CHAR_36 id PK
        CHAR_36 user_id UK,FK "NOT NULL"
        VARCHAR_150 name "NOT NULL"
        VARCHAR_200 branch
        VARCHAR_100 year
        TEXT bio
        TIMESTAMP created_at "DEFAULT CURRENT_TIMESTAMP"
    }
```

### Seed Data (`locations`)
| `id` | `name` |
|---|---|
| `fee` | `FEE-II` |
| `opps` | `OPPS` |
| `dbms` | `DBMS` |
| `dis` | `Discr` |

### Local File Storage
- **`server/uploads/`**: Uploaded files are stored locally on disk with sanitized unique filenames (`${Date.now()}_${randomHex}_${sanitizedFilename}`). `files.storage_path` stores only the basename, and `server/routes/files.js` validates paths to block path traversal.

---

## 7. API and External Integrations

All backend operations run through the Express REST API in `server/` (proxied by Vite from `/api/*` to `http://localhost:4000`):
- **Auth (`server/routes/auth.js`):** `POST /api/auth/signup`, `POST /api/auth/signin`, `GET /api/auth/me`, `POST /api/auth/forgot-password`, `POST /api/auth/reset-password`, `POST /api/auth/update-password`.
- **Files (`server/routes/files.js`):** `GET /api/files`, `GET /api/files/:id`, `POST /api/files`, `PATCH /api/files/:id`, `DELETE /api/files/:id`, `GET /api/files/:id/download`.
- **Profile (`server/routes/profile.js`):** `GET /api/profile`, `PUT /api/profile`.
- **Google Fonts CDN (`index.html` & `src/index.css`):** Loads `Plus Jakarta Sans`, `Outfit`, `Inter`, and `Material Symbols Outlined`.

---

## 8. Configuration and Environment Variables

### Environment Variables
Loaded via `dotenv` in `server/db.js` and `server/server.js` from `server/.env` (see `server/.env.example`):

| Variable | Required | Description | Default |
|---|---|---|---|
| `PORT` | No | Express API port | `4000` |
| `DB_HOST` | Yes | MySQL host | `127.0.0.1` |
| `DB_PORT` | No | MySQL port | `3306` |
| `DB_USER` | Yes | MySQL username | `root` |
| `DB_PASSWORD` | Yes | MySQL password (never commit) | `''` |
| `DB_NAME` | Yes | MySQL database name | `campus_vault` |
| `JWT_SECRET` | Yes | Secret used to sign/verify JWTs (server exits if missing) | None |
| `CLIENT_URL` | No | Frontend origin used in console password-reset links | `http://localhost:2100` |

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
- **`express`, `mysql2`, `bcrypt`, `jsonwebtoken`, `multer`, `dotenv`**: Backend REST API, MySQL 8 connection pool, password hashing, JWT auth, file uploads, and env loading.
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
1. User opens the app → `AuthProvider` checks `localStorage['campus_vault_token']` → if missing, `AppContent` renders `<Auth />`.
2. User switches tab to **Create Account**, enters `username`, `email`, and `password` (≥ 8 chars), and submits.
3. `Auth.jsx` validates inputs and calls `signUp(email, password, username)` → Express creates `users` + default `profiles` rows in MySQL and returns a JWT.
4. Once authenticated (`session` becomes truthy), `AppContent` mounts `BrowserRouter` and redirects `/` → `/dashboard`.
5. User navigates to `/profile`, edits `name`, `branch`, `year`, `bio`, and clicks **Save Profile** → `profileService.upsertProfile` writes to `profiles` and `refreshProfile` updates `AuthContext`.

### Workflow 2: Uploading & Viewing a Resource
1. User navigates to `/upload` (`Home.jsx`) via Sidebar or Header button.
2. User drops a file (≤ 25 MB) into the drop zone, selects a course (`LOCATIONS`), optionally enters a topic/chapter name, and submits.
3. `filesService.uploadFile` posts `FormData` to `POST /api/files` (`multer` saves to `server/uploads/` and inserts into MySQL `files` with `user_id` from the JWT).
4. App navigates to `/notes/:id` (`ResourceDetail.jsx`), which fetches the record via `filesService.fetchFileById(id)` and renders metadata + Share/Edit/Delete/Download actions.

### Workflow 3: Browsing, Filtering & Downloading
1. User navigates to `/browse` (`Browse.jsx`).
2. `Browse` fetches all files via `filesService.fetchFiles()`.
3. User types in the search bar (debounced 250 ms), clicks a course filter chip, chooses a sort order, or toggles Grid/List view.
4. User clicks **Download** → `filesService.downloadFile(note)` fetches `GET /api/files/:id/download` (which atomically increments `downloads` in MySQL and streams from `server/uploads/`), triggers a browser save, and updates UI state.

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

### Known Remaining Items
1. **Hardcoded `LOCATIONS`:** `LOCATIONS` in `src/api/filesService.js` is hardcoded rather than queried from the `locations` table.
2. **Full Page Reload on EmptyState CTAs:** `Dashboard.jsx`, `Browse.jsx`, and `Profile.jsx` use `window.location.href = '/upload'` instead of React Router's `navigate('/upload')`.
3. **Legacy CSS Files Present:** `src/App.css`, `src/Browse.css`, `src/Nav.css`, `src/components/Dashboard.css`, and `src/components/Home.css` are kept in the repository but unused by the active UI.

---

## 12. Development and Maintenance Guide

### Setup & Running Locally
```bash
# 1. Install dependencies
npm install

# 2. Configure environment variables in server/.env (copy from server/.env.example)
# DB_HOST=127.0.0.1
# DB_PORT=3306
# DB_USER=root
# DB_PASSWORD=your_mysql_password
# DB_NAME=campus_vault
# JWT_SECRET=your_random_secret

# 3. Initialize database in MySQL
# mysql -h 127.0.0.1 -P 3306 -u root -p < database/schema.sql
# mysql -h 127.0.0.1 -P 3306 -u root -p < database/seed.sql

# 4. Start both backend (:4000) and frontend (:2100)
npm run dev:all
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
Because `LOCATIONS` is currently hardcoded in `src/api/filesService.js` **and** mirrored as rows in the `locations` MySQL table (`database/seed.sql`), you must update **both** `LOCATIONS` in `src/api/filesService.js` and insert the matching row into `locations` in MySQL (due to the foreign key constraint `files.location_id REFERENCES locations(id)`).

---

## 13. Critical Instructions for Future AI Agents

1. **Check Active vs. Legacy Files Before Editing:**
   - The active browse page is **`src/Browse.jsx`** (imported in `src/App.jsx`), **not** inside `src/components/`.
   - The active layout is **`src/components/layout/Layout.jsx`**, **not** `src/Layout.jsx` (which is only a re-export shim).
   - `src/Login.jsx`, `src/SignUp.jsx`, `src/Nav.jsx`, and all `.css` files except `src/index.css` are legacy and unused. Do not modify them expecting UI changes.
2. **Preserve Normalized Note Shape:** `filesService.fetchFiles()` and `fetchFileById()` map DB column `name` → `title`, `location_id` → `location`, `created_at` → `date`, and `file_type` → `type`. However, `filesService.updateFile()` returns raw DB columns (`name`, `subject`, `location_id`). Callers like `Browse.jsx` and `ResourceDetail.jsx` manually map those back in `onSuccess`. Keep this mapping consistent.
3. **Do Not Break Auth / Recovery Gate in `src/App.jsx`:** `BrowserRouter` is intentionally mounted only when `session` is truthy and `isRecoveringPassword` is false. Changing this order without adding route guards will expose authenticated routes to unauthenticated users.
4. **Respect `user_id` Ownership Logic:** `files.user_id` (UUID) is the source of truth for Edit/Delete authorization (enforced on the Express server) and Dashboard/Profile filtering. `uploader` is computed dynamically via `JOIN users` + `LEFT JOIN profiles`.
5. **Preserve Styling Tokens:** Colors and dark mode rely on Tailwind v4 `@theme` variables and `:root.dark` overrides in `src/index.css`. Use semantic token classes (e.g., `bg-surface-container-lowest`, `text-on-surface`, `text-primary`) rather than hardcoded hex values so dark mode continues to work.
6. **Inspect Before Replacing:** Always read the target file and its callers (`filesService.js`, `AuthContext.jsx`, `App.jsx`) before refactoring, and run `npm run lint` and `npm run build` after any code change.
