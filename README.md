# Pocket Master — Class 6–10 Maths PWA MVP

Mobile-first Next.js (App Router) PWA where Class 6–10 NCERT students solve mathematics line-by-line on an **Interactive Step-by-Step Math Notebook**, catch mid-problem slips in real time with Socratic hints and **Riya (AI Classmate)**, clear **Playable 3-Day Spaced Rechecks**, track **NCERT Chapter Mastery**, and sync live to a role-protected **Teacher Misconception Heatmap**.

Recorded in [ADR-014-nextjs-class6-10-pwa-mvp.md](./docs/ADR-014-nextjs-class6-10-pwa-mvp.md).

## Quick Start

```bash
cd C:\Users\soham\pocket-master-mvp

# 1. Configure environment variables (PostgreSQL DATABASE_URL + TEST_DATABASE_URL, AUTH_SECRET >= 32 chars in production, GEMINI_API_KEY)
cp .env.example .env

# 2. Install dependencies
npm install

# 3. Apply PostgreSQL migrations (used for both local dev and deployments)
npm run db:migrate

# 4. (Optional, local/demo only) Populate Class 6–10 demo data & accounts
#    Generates random one-time demo passwords printed once to stdout unless DEMO_TEACHER_PASSWORD / DEMO_STUDENT_PASSWORD are set.
#    Refuses to wipe an already-populated DB unless SEED_RESET=true, and refuses in production unless ALLOW_DEMO_SEED=true.
npm run seed:demo

# 5. Build & start (or run `npm run dev` for development)
npm run build
npm start
```

### PostgreSQL Setup (Local, Cloud SQL on Cloud Run, Neon / Supabase)
- **Local PostgreSQL:** Create two databases (`pocket_master` and `pocket_master_test`), set `DATABASE_URL="postgresql://USER:PASS@localhost:5432/pocket_master"` and `TEST_DATABASE_URL="postgresql://USER:PASS@localhost:5432/pocket_master_test"`, then run `npm run db:migrate` and `npm run db:migrate:test`.
- **Google Cloud Run + Cloud SQL (Unix Socket):** Prisma supports Cloud SQL Auth Proxy Unix sockets directly via:
  `DATABASE_URL="postgresql://USER:PASS@localhost/pocket_master?host=/cloudsql/PROJECT:REGION:INSTANCE"`
  Store this URL in Secret Manager and attach `--add-cloudsql-instances=PROJECT:REGION:INSTANCE` to Cloud Run (never run migrations on container startup).
- **Neon / Supabase:** Copy the PostgreSQL URI (`?sslmode=require`) into `DATABASE_URL`, and configure a separate branch/database for `TEST_DATABASE_URL`.
- **Deployment Health Check:** `GET /api/health` executes `SELECT 1` against PostgreSQL and returns `200` (`status: "ok"`) or `503` (`status: "failed"`).

Open:
- **Launcher:** `http://localhost:3000`
- **Sign In / Create Account:** `http://localhost:3000/login`, `http://localhost:3000/register`
- **Persistent Student Dashboard & Step-by-Step Math Notebook:** `http://localhost:3000/student` (`?notebook=<id>`)
- **Teacher Misconception Heatmap (Teacher Role Protected):** `http://localhost:3000/teacher`

### Demo Accounts (`npm run seed:demo`)
- Running `npm run seed:demo` on an empty local database seeds students `S1`–`S28` (`s1@pocketmaster.edu`..`s28@pocketmaster.edu`) and teacher `T1` (`teacher@pocketmaster.edu`).
- Passwords are never hardcoded: set `DEMO_TEACHER_PASSWORD` and `DEMO_STUDENT_PASSWORD` in `.env` before seeding, or copy the one-time generated passwords printed to the terminal.
- **Teacher Registration Invite Code:** Set `TEACHER_INVITE_CODE` in `.env` to enable new Teacher sign-ups; leaving it empty disables teacher self-registration completely.

## Core Capabilities, Auth & Guardrails

- **Interactive Step-by-Step Math Notebook (`/api/notebooks`, `/api/notebooks/[id]/steps`, `/api/notebooks/[id]/next`):**
  - Ruled digital scratchpad where students solve any typed, photographed, chapter, or recheck problem line-by-line (`Step #01`, `Step #02`, ...) with KaTeX math preview, math keypad chips, and trilingual Web Speech (`en`, `hi`, `mr`).
  - **Deterministic Chapter Practice + Live-Only Gemini Engine:** Picking any NCERT chapter/difficulty runs deterministically via `parametric-generator.ts` with zero AI calls; typed/photographed custom problems, non-trivial equation steps, and classmate turns call live Gemini (`GEMINI_DIAGNOSIS_MODEL` defaulting to `gemini-3.8-flash`, `GEMINI_CHAT_MODEL` defaulting to `gemini-3.5-flash-lite`) protected by concurrency limiting (`GEMINI_MAX_CONCURRENCY`, default `6`), 429 exponential backoff with `Retry-After` support, and a 24-hour bootstrap cache. When `GEMINI_API_KEY` is missing, AI endpoints fail fast with `503 GEMINI_API_KEY_MISSING` (no fabricated fallback answers).
  - **Mid-Problem Slip Catch + Live Teacher Sync:** Highlights the exact faulty line in amber with a Socratic micro-nudge (answer-leak protected), lets students edit/fix the line in place or open **Riya (Confused Classmate)** inline, and logs the misconception live to `/teacher`.
  - **1-Question Instant Adaptation (`~1.2s`):** Zero-slip solves automatically step up difficulty (`Easy → Medium → Hard → Boss`); slips generate a **Targeted Twin** testing that exact trap with fresh numbers.
- **Persistent Student Dashboard (`/api/dashboard`):**
  - Zero lost work on browser refresh (`?notebook=<id>` + SQLite persistence), **Continue Where You Left Off**, **Playable 3-Day Spaced Rechecks (`Due Now` & `Upcoming`)**, and **NCERT Chapter Mastery Radar**.
- **Authentication, Lockout, RBAC & Rate Limiting (`Auth.js v5` + Node `scrypt`):**
  - Supports **Google OAuth** and **Roll Code / Email + Password** credentials with DB-backed brute-force lockout (5 consecutive failed attempts lock an account for 15 minutes with generic errors).
  - Linking Google OAuth to an existing email clears any pre-registered `password_hash` so pre-registration cannot take over a verified Google user's account.
  - Authenticated rate limits are keyed strictly on `user.id` plus a per-user daily AI cap (`AI_DAILY_LIMIT_PER_USER`, default `300`). Unauthenticated `/api/auth/register` and credential login endpoints read client IPs only from the operator-configured `TRUSTED_IP_HEADER` (e.g., `cf-connecting-ip`, `x-real-ip`, `x-vercel-forwarded-for`).
  - Uploaded photos (`<= 2 MB`, magic-byte verified) stay strictly in memory (`sessions.image_url` enforced `NULL` by SQL `CHECK`), and zero PII ever enters Gemini prompts.

## Verification Commands

```bash
npm run typecheck   # Strict TypeScript check
npm run lint        # ESLint Next.js Core Web Vitals + TypeScript
npm test            # All Vitest suites (Security, Notebook, Auth, RBAC, Ladder, Grader, Guardrails, E2E)
npm run db:migrate  # Apply Prisma database migrations
npm run seed:demo   # Populate local demo data (SEED_RESET=true to reset non-empty DB)
npm run build       # Production Next.js build
```
