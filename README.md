# NurseSafe Karaikal — Clinical Safety Lab

Interactive bilingual (**English / தமிழ்**) clinical safety simulation and competency training platform for nursing students and healthcare staff. Features six scenario-based safety modules (120 clinical questions), biomedical waste segregation and PPE sequence simulators, an emergency needle-stick PEP guide, authenticated progress tracking, printable certificates, student feedback management, and spreadsheet dataset exports.

---

## Architecture

| Layer | Technology | Role |
| --- | --- | --- |
| **Frontend** | React 19, TypeScript, Vite 8, Tailwind CSS v4 | Single-page application with bilingual curriculum, interactive quizzes, simulators, dashboards, and certificates |
| **Backend API** | Express 4 (`server.ts`, bundled to `dist-server/server.js`) | Serves curriculum metadata, verifies Supabase JWTs, grades quizzes authoritatively, manages feedback & audit logs, and generates `.xlsx` / `.csv` / `.json` exports |
| **Serverless Entry** | `api/index.ts` + `vercel.json` | Safely rewrites `/api/*` and `/dataset` requests into the exported Express app on Vercel |
| **Database & Auth** | Supabase (PostgreSQL + Auth + RLS) | Stores `clinical_sessions`, `student_feedback`, `admin_users`, and `audit_logs` with strict ownership and admin-role RLS |
| **Edge / Security** | Cloudflare (DNS, CDN, WAF, SSL) | Proxies public domain traffic to Vercel; caches static images while bypassing cache for `/api/*` |
| **Package Manager** | Bun (`bun.lock`) | Standard package manager and lockfile (do not commit `package-lock.json`) |

---

## Prerequisites

- **Bun** `>= 1.1` (recommended package manager)
- **Node.js** `>= 22.0.0` (required for production `node dist-server/server.js` execution)
- A **Supabase** project (for Auth, persistence, feedback, admin review, and exports)
- A **Vercel** account (hosting frontend and serverless API)
- A **Cloudflare** account (optional custom domain DNS, CDN, WAF, and SSL)

---

## Local Installation

```bash
git clone https://github.com/Parkavi2508/NurseKaraikal.git
cd NurseKaraikal
bun install
cp .env.example .env
```

Fill in `.env` with your Supabase credentials (never commit `.env`):

| Variable | Scope | Description |
| --- | --- | --- |
| `PORT` | Server | Optional HTTP port (defaults to `3000`) |
| `NODE_ENV` | Server | `development` or `production` |
| `SUPABASE_URL` | Server only | Your Supabase project URL |
| `SUPABASE_SERVICE_ROLE_KEY` | Server only | Service-role key (**never expose to client or commit**) |
| `SUPABASE_SECRET_KEY` | Server only | Optional fallback alias if using Supabase secret API keys |
| `VITE_SUPABASE_URL` | Client (build-time) | Same Supabase project URL for browser Auth |
| `VITE_SUPABASE_ANON_KEY` | Client (build-time) | Publishable anon key only (safe for browser use with RLS) |

---

## Development, Build & Verification

```bash
# Start full-stack dev server (Express API + Vite middleware on port 3000)
bun run dev

# Type-check / lint
bun run lint

# Build frontend (dist/) and Node.js 22 production server bundle (dist-server/server.js)
bun run build

# Run production build locally (Node.js 22+)
NODE_ENV=production bun run start

# Remove build artifacts
bun run clean

# Dependency security audit
bun audit
```

---

## Supabase Setup (Migrations & Admin Provisioning)

Apply the two existing migrations in order using the Supabase SQL Editor or Supabase CLI (do **not** alter existing production records):

1. `supabase/migrations/20261203_00_base_tables.sql` — creates `clinical_sessions` and `student_feedback` with RLS enabled (deny-by-default).
2. `supabase/migrations/20261203_phase1_security_audit.sql` — creates `admin_users` and `audit_logs`, adds `user_id` ownership and `submission_nonce` uniqueness deduplication, and applies strict ownership/admin RLS policies.

### Creating an Administrator Account

Admin access is verified **exclusively** on the server using:
- `auth.users.app_metadata.role = 'admin'`, **or**
- an active row in `public.admin_users` (`is_active = true`).

Never store roles in user-editable `user_metadata`. To grant an existing Supabase user admin privileges, run in the Supabase SQL Editor:

```sql
INSERT INTO public.admin_users (user_id, email, is_active)
VALUES ('<AUTH_USER_UUID>', 'admin@institution.edu', true)
ON CONFLICT (user_id) DO UPDATE SET is_active = true;
```

In **Supabase Dashboard → Authentication → URL Configuration**, set your production domain as **Site URL** and add your local and production domains to **Redirect URLs**. Keep **Confirm Email** enabled for student self-registration.

---

## API Endpoint Reference

### Public Endpoints (No Auth Required)

| Method | Path | Description |
| --- | --- | --- |
| `GET` | `/api/health` | Service health check and Supabase connection status |
| `GET` | `/api/modules` | Sanitized module list (correct-answer flags stripped) |
| `GET` | `/api/modules/:id` | Single sanitized module |
| `GET` | `/api/tools/waste-items` | Biomedical waste sorter reference data |
| `GET` | `/api/tools/ppe-steps` | PPE donning and doffing sequence steps |
| `GET` | `/api/tools/pep-algorithm` | Emergency needle-stick PEP protocol steps |

### Authenticated Learner Endpoints (`Authorization: Bearer <Supabase JWT>`)

| Method | Path | Description |
| --- | --- | --- |
| `GET` | `/api/auth/me` | Returns verified user identity and `isAdmin` status |
| `GET` | `/api/sessions` | Returns caller's own sessions (or all sessions for admins) |
| `POST` | `/api/sessions` | Server-side quiz grading with `submissionNonce` deduplication |
| `GET` | `/api/feedback` | Returns caller's own feedback (or all feedback for admins) |
| `POST` | `/api/feedback` | Submits validated `Pending` feedback |
| `GET` | `/api/download/excel` | Downloads `.xlsx` workbook (formula-injection escaped) |
| `GET` | `/api/download/csv` | Downloads `.csv` dataset (formula-injection escaped) |
| `GET` | `/api/download/json` | Downloads `.json` dataset |

### Administrator-Only Endpoints

| Method | Path | Description |
| --- | --- | --- |
| `PATCH` | `/api/feedback/:id/review` | Marks feedback `Reviewed` (syncs column & JSONB) and writes audit log |
| `DELETE` | `/api/feedback/:id` | Deletes feedback record and writes audit log |
| `GET` | `/api/audit-logs` | Retrieves latest 200 administrative audit entries |
| `GET` | `/api/dataset` / `/dataset` | Full clinical sessions dataset JSON |
| `DELETE` | `/api/sessions` | Explicitly disabled (`403`) to preserve official clinical records |

---

## Deploying to Vercel

1. Connect the GitHub repository in Vercel.
2. Vercel detects `bun.lock` (`bun install`), runs the `buildCommand` (`bun run build`), serves `dist/`, and deploys `api/index.ts` using `vercel.json` (which includes `src/data/**`, `src/types/**`, and `server.ts` via `functions.includeFiles`).
3. Configure Environment Variables in **Vercel Project Settings → Environment Variables**:
   - Server-only: `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `CLOUDFLARE_ORIGIN_SECRET` (optional but strongly recommended when proxying through Cloudflare)
   - Frontend (build-time): `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`
4. Trigger a production deployment and verify:
   - `GET https://<domain>/api/health` returns `supabaseConnected: true`.
   - `GET https://<domain>/api/sessions` without a token returns `401 Unauthorized`.

---

## Cloudflare Integration (DNS, CDN, WAF, SSL)

For Phase 1, **Cloudflare** sits in front of **Vercel** (do not migrate to Cloudflare Workers):

1. **DNS**: Point your custom domain `CNAME` / `A` records to Vercel with Cloudflare proxy enabled (orange cloud) once Vercel verifies the domain.
2. **SSL/TLS**: Set SSL mode to **Full (strict)** with **Always Use HTTPS** and **Minimum TLS Version 1.2**.
3. **Cache Rules**:
   - **Bypass Cache** for `/api/*` and `/dataset` (responses already return `Cache-Control: no-store, no-cache, must-revalidate, private`).
   - **Cache** static assets (`/images/*`, `/assets/*`) respecting origin headers.
4. **WAF & Rate Limiting**:
   - Enable Cloudflare Managed Ruleset and Bot Fight Mode as appropriate.
   - Add a Cloudflare WAF rate-limiting rule for `/api/auth/me`, `/api/sessions`, and `/api/feedback` (because serverless instances do not share in-memory rate-limit counters across cold starts).
5. **Authenticated Client IP Forwarding (`CF-Connecting-IP`)**:
   - Generate a high-entropy random secret (e.g., `openssl rand -hex 32`) and save it as `CLOUDFLARE_ORIGIN_SECRET` in **Vercel Project Settings → Environment Variables** (server-only; never add a `VITE_` prefix or commit it).
   - In **Cloudflare Dashboard → Rules → Transform Rules → Modify Request Header**, create a rule for incoming requests to your hostname (e.g., `http.host eq "your-domain.com"`):
     - Action: **Set static**
     - Header name: `X-Cloudflare-Origin-Secret`
     - Value: `<same secret stored in Vercel>`
   - `server.ts` validates this header with constant-time comparison (`crypto.timingSafeEqual`) and verifies `CF-Connecting-IP` with `net.isIP()` before trusting it. If the secret is missing, invalid, or the IP header is malformed, the server safely falls back to standard Express/Vercel `req.ip` handling.

---

## Security Notes

- Keep `SUPABASE_SERVICE_ROLE_KEY` / `SUPABASE_SECRET_KEY` strictly on the server.
- All CSV and `.xlsx` exports sanitize leading formula characters (`=`, `+`, `-`, `@`, tab, CR).
- Baseline security headers (`X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`, `Strict-Transport-Security`, `Cross-Origin-Resource-Policy`) are enforced by `server.ts` and `vercel.json`.
- `.env*` (except `.env.example`), `.vercel/`, `dist-server/`, `supabase/.temp`, and key files are ignored via `.gitignore`.
- Quiz answer keys are still bundled in client JS to provide instant interactive feedback during practice, while authoritative scores and certificate pass status (`>= 80%`) are strictly recomputed on the server during `POST /api/sessions`.
