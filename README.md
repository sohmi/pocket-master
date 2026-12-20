# Pocket Master

**A mobile-first Class 6–10 NCERT maths web app where students solve problems line by line, teach a confused AI classmate that makes their exact mistake, and feed a live, classroom-scoped Teacher Misconception Heatmap.**

---

## The Problem & the Idea

Students in Classes 6–10 rarely miss a whole chapter—they repeat one specific slip (adding denominators, dropping the `2ab` term in `(a + b)^2`, flipping a sign on transpose, or confusing HCF with LCM). Static answer keys mark the final result wrong without catching the line where reasoning broke.

Pocket Master flips the loop:
1. **Catch the exact slip:** The student works line by line on an interactive notebook (or submits a typed/photographed attempt). Valid intermediate lines lock in; the first wrong line is flagged in place.
2. **Teach an AI classmate (Riya):** When a slip is caught, the student can open Riya—a confused AI classmate who made the exact same mistake—and explain *why* the rule fails in English, Hindi, or Marathi (text or Web Speech voice).
3. **Prove mastery in code & recheck in 3 days:** Mastery is verified on a fresh problem graded by deterministic TypeScript maths code (never trusting an LLM alone for final arithmetic), and a playable **3-day spaced recheck** is scheduled automatically.

---

## Project Status

Verified on this branch (`npm run typecheck`, `npm run lint`, and `npm test` against PostgreSQL `TEST_DATABASE_URL`: **16/16 test files, 59/59 tests passing**).

| Area | Status | Notes |
|---|---|---|
| Interactive step-by-step math notebook & hybrid grader | Built | `<10 ms` symbolic fast-path + live Gemini step check, simplified-form check, false-slip override, owner-only `"I think this is correct"` disputes |
| Confused AI classmate (Riya) & Prove-It-Twice flow | Built | Trilingual (`en`, `hi`, `mr`), Web Speech STT/TTS, answer-leak & arithmetic guardrails |
| Deterministic NCERT chapter drills | Built | Zero AI calls via `parametric-generator.ts`; works with `GEMINI_API_KEY` empty |
| Persistent student dashboard & 3-day rechecks | Built | URL-persisted `?notebook=<id>`, resumable work, playable due rechecks, chapter mastery radar |
| Auth, RBAC, lockout & classroom scoping | Built | Auth.js v5 (`scrypt`), optional Google OAuth, 5-attempt 15-min lockout, teacher invite code, classroom join codes |
| Teacher Misconception Heatmap | Built | Light-mode Class/Topic matrix scoped strictly to each teacher's classrooms + 5-min interventions |
| PostgreSQL migrations & Cloud Run packaging | Built | 3 PostgreSQL migrations (`migration.sql` + `down.sql`), standalone `Dockerfile`, `docs/DEPLOY.md`, `/api/health` |
| Static-shell PWA (icons, offline page, SW) | Built | Production-only `public/sw.js`; never caches `/api/*` or authenticated routes |
| Live production deployment | Not yet deployed | Packaging & Cloud Run PowerShell guide ready in [docs/DEPLOY.md](./docs/DEPLOY.md) |
| Automated CI workflow / Email verification | Not built | No GitHub Actions workflow yet; credentials signup does not send verification emails |
| Native mobile / Flutter app | Not in this repo | Web-first PWA only (Next.js + TypeScript) |

---

## How It Works

**Student journey (`/student`):** Sign in with a roll code, email, or Google → pick a due 3-day recheck, an NCERT chapter (zero AI calls), or type/snap a homework question → write steps line by line (`#01`, `#02`, ...) → fix any amber-flagged slip directly or talk it through with Riya → solve cleanly to level up (`Easy → Medium → Hard → Boss`) or get a targeted twin problem.

**Teacher journey (`/teacher`):** Sign up with `TEACHER_INVITE_CODE` → create a classroom and share its 6-character join code → filter the live heatmap by Class and Topic (only students enrolled in that teacher's classrooms appear) → click any cell to inspect the student's wrong step and suggested 5-minute classroom intervention.

```text
Browser PWA (/student, /teacher, KaTeX, Web Speech, static-only sw.js)
        │  HTTPS / Auth.js v5 (HttpOnly JWT + RBAC + Rate Limits)
        ▼
Next.js 15 App Router (src/app/api/*, standalone server.js)
   ├── Deterministic Layer: math-grader.ts, simplified-form.ts, parametric-generator.ts
   ├── Live Gemini Layer:   notebook-ai.ts, gemini-service.ts, answer-key-verifier.ts,
   │                        ai-runtime.ts (concurrency cap, 429 backoff, 24h cache)
   └── Guardrails:          classmate-guardrails.ts, zero-PII prompt builders, in-memory image check
        │
        ▼
PostgreSQL (Prisma 6 — users, classrooms, sessions, messages, notebook_problems, notebook_steps)
```

---

## Safety & Privacy

- **No personal data sent to AI models:** Prompt builders run `assertZeroPiiInObject` and reject identity fields (`student_id`, `email`, `name`, `class_name`, `password_hash`); student text is wrapped in untrusted input delimiters.
- **Maths checked in code & server-only answer keys:** Final answers and simplified forms are graded deterministically without `eval()` (`src/server/grading/math-grader.ts`, `simplified-form.ts`); `canonical_answer` is stripped from all client DTOs, and newly generated LLM answer keys are independently cross-solved before acceptance.
- **Photos stay in memory only:** Uploads (`<= 2 MB`, JPEG/PNG/WebP magic-byte checked) are never written to disk or storage, and `sessions.image_url` is enforced `NULL` by a PostgreSQL `CHECK ("image_url" IS NULL)` constraint.
- **Classroom isolation & auth hardening:** Unassigned students and other teachers' students are never visible on `/teacher`. Accounts lock for 15 minutes after 5 failed logins; linking Google OAuth clears any pre-registered password hash.
- **Synthetic data only (minors):** `prisma/seed.ts` uses synthetic student names, generates random one-time passwords by default, refuses to run in production without `ALLOW_DEMO_SEED=true`, and refuses to wipe an existing database without `SEED_RESET=true`.

---

## Tech Stack

- **Frontend:** Next.js 15 (App Router, `output: "standalone"`), React 19, TypeScript, Tailwind CSS v4, KaTeX, Lucide React, Web Speech API (`en`, `hi`, `mr`).
- **Backend & Auth:** Next.js Route Handlers, Zod, Auth.js v5 (`next-auth`), Node `scrypt` + `timingSafeEqual`.
- **Database:** PostgreSQL + Prisma 6 (supports local TCP, Neon/Supabase `?sslmode=require`, and Cloud SQL `?host=/cloudsql/...`).
- **AI Models (`src/lib/env.ts`):** `@google/genai` configured via env (`GEMINI_DIAGNOSIS_MODEL=gemini-3.8-flash`, `GEMINI_CHAT_MODEL=gemini-3.5-flash-lite`, `GEMINI_GRADING_FALLBACK_MODEL=gemini-3.5-flash-lite`). Live-only: missing `GEMINI_API_KEY` returns `503` (no fabricated AI fallback).

---

## Repo Layout & Docs Index

```text
.
├── docs/                # Architecture decision record & Cloud Run deployment guide
├── prisma/              # PostgreSQL schema, 3 SQL migrations (+ down.sql), demo seed
├── public/              # PWA icons (192, 512, maskable), offline.html, static-only sw.js
├── scripts/             # migrate-test-db.ts, pilot-report.ts
├── src/
│   ├── app/             # Pages (/student, /teacher, /login, /register) & /api/* routes
│   ├── components/      # NotebookCanvas, StudentDashboardHome, TeacherDashboard, MathText
│   ├── lib/             # env.ts, errors.ts, i18n.ts, interventions.ts, logger.ts
│   └── server/          # ai/, auth/, db/, grading/, guardrails/, prompts/, services/
├── tests/               # 16 Vitest suites (runs strictly against TEST_DATABASE_URL)
├── Dockerfile           # Multi-stage standalone image (migrations run via separate job)
└── .env.example         # Environment variable template (defaults, no secrets)
```

**Docs:**
- [ADR-014: Standalone Next.js Class 6–10 PWA MVP](./docs/ADR-014-nextjs-class6-10-pwa-mvp.md) (`Status: accepted`)
- [Cloud Run + Cloud SQL Deployment Guide (PowerShell)](./docs/DEPLOY.md)
- [Environment Configuration Reference](./.env.example)

---

## Run It Locally

Requires Node.js 22+ and a PostgreSQL database (create two separate databases: `pocket_master` and `pocket_master_test`).

```bash
cp .env.example .env      # Set DATABASE_URL, TEST_DATABASE_URL, AUTH_SECRET (>=32 chars in prod), GEMINI_API_KEY
npm install
npm run db:migrate        # Apply PostgreSQL migrations to DATABASE_URL
npm run db:migrate:test   # Apply PostgreSQL migrations to TEST_DATABASE_URL
npm run seed:demo         # Optional: seeds T1, demo classroom DEMO26, and synthetic S1-S28 (prints one-time passwords)
npm run dev               # Development server on http://localhost:3000
```

Production build, tests, and pilot step-dispute report:

```bash
npm run typecheck         # TypeScript strict check
npm run lint              # ESLint across src/, tests/, prisma/
npm test                  # Run all 16 Vitest suites against TEST_DATABASE_URL
npm run build && npm start
npm run pilot:report      # Print total steps, AI-judged steps, slips, disputed slips & dispute rate
```

---

## Live Demo

No live deployment URL is configured yet. Follow [docs/DEPLOY.md](./docs/DEPLOY.md) to deploy to Google Cloud Run + Cloud SQL (with Secret Manager, a separate migration job, and `--min-instances=0` scale-to-zero cost safety) and verify `GET /api/health`.

---

## Free-Tier & Pilot Note

Free Gemini API tiers and seeded synthetic accounts are strictly for local development and demos. Running a real pilot with Class 6–10 students (minors) requires a paid/billing-protected Gemini tier with appropriate data-handling terms, school and parental consent, unique production secrets in Secret Manager, and disabling demo seeding (`ALLOW_DEMO_SEED=false`).

---

## License

License: not yet chosen.
