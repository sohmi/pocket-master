# Pocket Master — Class 6–10 NCERT Maths PWA

Mobile-first Next.js 15 (App Router) PWA where Class 6–10 NCERT students solve mathematics line-by-line on an **Interactive Step-by-Step Math Notebook**, catch mid-problem slips in real time with Socratic hints and **Riya (AI Classmate)**, clear **Playable 3-Day Spaced Rechecks**, track **NCERT Chapter Mastery**, and sync live to a classroom-scoped **Teacher Misconception Heatmap**.

- Architecture Decision Record: [docs/ADR-014-nextjs-class6-10-pwa-mvp.md](./docs/ADR-014-nextjs-class6-10-pwa-mvp.md)
- Google Cloud Run + Cloud SQL Deployment Guide: [docs/DEPLOY.md](./docs/DEPLOY.md)

## Tech Stack

- **App & UI:** Next.js 15 (App Router, `output: "standalone"`), React 19, TypeScript, Tailwind CSS v4, KaTeX, Lucide Icons, Web Speech API (`en`, `hi`, `mr`), production-only static-shell PWA Service Worker.
- **Database:** PostgreSQL + Prisma 6 (SQL migrations with `down.sql` rollbacks and PostgreSQL `CHECK` constraints).
- **Auth & Security:** Auth.js v5 (`next-auth`), Node `scrypt` + `timingSafeEqual`, optional Google OAuth, DB-backed brute-force lockout, RBAC, and classroom-scoped teacher analytics.
- **AI & Grading:** `@google/genai` (live-only Gemini 3.5/3.8) paired with a zero-`eval()` deterministic symbolic math grader and deterministic NCERT chapter problem generator.

---

## Quick Start (Local PostgreSQL)

```bash
# 1. Configure environment variables (see .env.example)
cp .env.example .env

# 2. Install dependencies
npm install

# 3. Apply PostgreSQL migrations (used for both local dev and deployments)
npm run db:migrate

# 4. (Optional, local/demo only) Populate Class 6–10 demo data & accounts
#    Generates random one-time demo passwords printed once to stdout unless
#    DEMO_TEACHER_PASSWORD / DEMO_STUDENT_PASSWORD are set.
#    Refuses to wipe a non-empty DB unless SEED_RESET=true, and refuses in
#    production unless ALLOW_DEMO_SEED=true.
npm run seed:demo

# 5. Build & start (or run `npm run dev` for local development)
npm run build
npm start
```

Open:
- **Launcher:** `http://localhost:3000`
- **Sign In / Register:** `http://localhost:3000/login`, `http://localhost:3000/register`
- **Student Dashboard & Step-by-Step Math Notebook:** `http://localhost:3000/student` (`?notebook=<id>`)
- **Teacher Misconception Heatmap (Teacher Role Protected):** `http://localhost:3000/teacher`
- **Health Check:** `http://localhost:3000/api/health`

### PostgreSQL Setup (Local, Cloud SQL on Cloud Run, Neon / Supabase)
- **Local PostgreSQL:** Create two separate databases (`pocket_master` and `pocket_master_test`), set `DATABASE_URL` and `TEST_DATABASE_URL` in `.env`, then run `npm run db:migrate` and `npm run db:migrate:test`.
- **Google Cloud Run + Cloud SQL (Unix Socket):** Prisma supports Cloud SQL Auth Proxy sockets directly via:
  ```env
  DATABASE_URL="postgresql://USER:PASS@localhost/pocket_master?host=/cloudsql/PROJECT:REGION:INSTANCE"
  ```
  See [docs/DEPLOY.md](./docs/DEPLOY.md) for full Windows PowerShell deployment commands with Secret Manager and a separate Cloud Run Migration Job (`prisma migrate deploy` never runs on container startup).
- **Neon / Supabase:** Copy the PostgreSQL URI (`?sslmode=require`) into `DATABASE_URL`, and configure a separate branch/database for `TEST_DATABASE_URL`.
- **Health Check (`GET /api/health`):** Runs `SELECT 1` against PostgreSQL and returns `200` (`status: "ok"`, `database: "ok"`) or `503` (`status: "failed"`, `database: "failed"`).

### Demo Accounts (`npm run seed:demo`)
- Seeding an empty local database creates teacher `T1` (`teacher@pocketmaster.edu`), a demo classroom (`join_code: DEMO26`), and 28 students `S1`–`S28` (`s1@pocketmaster.edu`–`s28@pocketmaster.edu`) enrolled in that classroom.
- Passwords are never hardcoded: set `DEMO_TEACHER_PASSWORD` and `DEMO_STUDENT_PASSWORD` in `.env` before seeding, or copy the one-time generated passwords printed to stdout.
- **Teacher Registration Invite Code:** Set `TEACHER_INVITE_CODE` to allow new teacher sign-ups; leaving it empty disables teacher self-registration completely.

---

## Core Capabilities & Engineering Guardrails

- **Interactive Step-by-Step Math Notebook (`/api/notebooks`, `/api/notebooks/[id]/steps`, `/api/notebooks/[id]/next`):**
  - Ruled digital scratchpad where students solve typed, photographed, chapter, or recheck problems line-by-line (`Step #01`, `Step #02`, ...) with live KaTeX preview, math keypad chips, and trilingual Web Speech (`en`, `hi`, `mr`).
  - **Deterministic Chapter Practice + Live-Only Gemini:** Picking any NCERT chapter/difficulty generates gradable problems deterministically via `parametric-generator.ts` with zero AI calls. Typed/photographed problems, non-trivial equation steps, and classmate turns call live Gemini (`GEMINI_DIAGNOSIS_MODEL` defaulting to `gemini-3.8-flash`, `GEMINI_CHAT_MODEL` defaulting to `gemini-3.5-flash-lite`) protected by an in-process concurrency limiter (`GEMINI_MAX_CONCURRENCY`), 429 exponential backoff with jitter + `Retry-After` support (max 2 retries), a 24-hour bootstrap cache, and automatic 3-second UI retry that never clears the student's typed line. When `GEMINI_API_KEY` is missing, AI endpoints fail fast with `503 GEMINI_API_KEY_MISSING` (no fabricated fallback answers).
  - **Grading Correctness & Dispute Measurement:**
    - Newly generated LLM problem answer keys are independently solved from scratch without showing the first answer (up to 2 regenerations; rejects with a friendly `422` on persistent mismatch).
    - A shared simplified-form verifier (`src/server/grading/simplified-form.ts`) prevents echoed prompts (`(x+3)^2`), uncombined like terms (`x^2+3x+3x+9`), and unreduced fractions (`2/4`) from passing as final answers across notebook, practice-ladder, and prove-it paths.
    - False AI `"slip"` verdicts on expression lines that are mathematically value-equivalent to the previous valid step or problem expression are overridden to `"valid_step"`.
    - Every slip card includes an owner-only **"I think this is correct"** link (`PATCH /api/notebooks/[id]/steps`) tracked by `npm run pilot:report`.
  - **1-Question Instant Adaptation:** Zero-slip solves level up (`Easy → Medium → Hard → Boss`); slips generate a **Targeted Twin** testing that exact misconception with fresh numbers.
- **Persistent Student Dashboard (`/api/dashboard`):**
  - Zero lost work on browser refresh (`?notebook=<id>` + PostgreSQL persistence), **Continue Where You Left Off**, **Playable 3-Day Spaced Rechecks (`Due Now` & `Upcoming`)**, and **NCERT Chapter Mastery Radar**.
- **Teacher Classroom Scoping (`/api/classrooms`, `/api/classrooms/join`, `/api/teacher/heatmap`):**
  - Teachers create classrooms and share 6-character join codes; students enter a code at registration or later from the profile bar.
  - `/teacher` and `/api/teacher/heatmap` strictly scope all analytics to students enrolled in classrooms owned by the signed-in teacher—unassigned students and other teachers' students are never visible.
- **Auth, Security, Privacy & PWA:**
  - DB-backed login lockout (5 consecutive failed attempts lock the account for 15 minutes with generic errors to prevent account enumeration).
  - Linking Google OAuth to an existing email clears any pre-registered `password_hash` to prevent pre-registration account takeover.
  - Authenticated rate limits are keyed strictly on `user.id` with periodic bucket cleanup and a per-user UTC-day AI cap (`AI_DAILY_LIMIT_PER_USER`, default `300`). Unauthenticated register/login limits read client IPs strictly from `TRUSTED_IP_HEADER`.
  - Uploaded photos (`<= 2 MB`, magic-byte validated JPEG/PNG/WebP) stay strictly in memory (`sessions.image_url` enforced `NULL` by PostgreSQL `CHECK`), and zero PII ever enters Gemini prompts.
  - Production-only static-shell service worker (`public/sw.js` + `public/offline.html`) caches static icons/bundles only and strictly never caches `/api/*` or authenticated pages.

---

## Environment Variables

| Variable | Default | Description |
|---|---|---|
| `DATABASE_URL` | *(required)* | PostgreSQL connection string (TCP or Cloud SQL `?host=/cloudsql/...`) |
| `TEST_DATABASE_URL` | *(required for tests)* | Separate PostgreSQL test database (Vitest refuses if equal to `DATABASE_URL`) |
| `AUTH_SECRET` | *(required ≥32 chars in prod)* | Auth.js v5 JWT signing secret |
| `AUTH_TRUST_HOST` | `"true"` | Required behind reverse proxies (Cloud Run / Vercel) |
| `GEMINI_API_KEY` | `""` | Google Gemini API key for live AI steps, vision, and classmate chat |
| `GEMINI_DIAGNOSIS_MODEL` | `"gemini-3.8-flash"` | Primary model for multimodal/diagnosis calls |
| `GEMINI_CHAT_MODEL` | `"gemini-3.5-flash-lite"` | Primary model for fast step verification & classmate chat |
| `GEMINI_GRADING_FALLBACK_MODEL` | `"gemini-3.5-flash-lite"` | Model for natural-language semantic equivalence checks |
| `GEMINI_FALLBACK_MODELS` | `"gemini-3.8-flash,gemini-3.6-flash,gemini-flash-latest"` | Comma-separated fallback model chain |
| `GEMINI_TIMEOUT_MS` | `"35000"` | Per-request Gemini timeout budget in ms |
| `GEMINI_MAX_CONCURRENCY` | `"6"` | Max concurrent in-flight Gemini requests per instance |
| `TEACHER_INVITE_CODE` | `""` | Invite code for teacher signup (empty disables teacher signup) |
| `TRUSTED_IP_HEADER` | `""` | Proxy-injected client IP header (e.g., `x-forwarded-for` on Cloud Run, `cf-connecting-ip`) |
| `AI_DAILY_LIMIT_PER_USER` | `"300"` | Max AI-backed endpoint calls per user per UTC day |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | `""` | Optional Google OAuth credentials |
| `ALLOW_DEMO_SEED` / `SEED_RESET` | `"false"` | Safety gates for `npm run seed:demo` |
| `DEMO_TEACHER_PASSWORD` / `DEMO_STUDENT_PASSWORD` | `""` | Optional demo seed passwords (random one-time generated if unset) |

---

## Verification & Operations Commands

```bash
npm run typecheck         # Strict TypeScript check
npm run lint              # ESLint Next.js Core Web Vitals + TypeScript
npm run db:migrate        # Apply PostgreSQL migrations to DATABASE_URL
npm run db:migrate:test   # Apply PostgreSQL migrations to TEST_DATABASE_URL
npm test                  # Run all 16 Vitest suites against TEST_DATABASE_URL
npm run seed:demo         # Populate local demo data (SEED_RESET=true to reset non-empty DB)
npm run pilot:report      # Print step count, AI-judged steps, slips, disputed slips & dispute rate
npm run build             # Production Next.js standalone build
```
