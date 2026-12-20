# Pocket Master — Class 6–10 Maths PWA MVP

Mobile-first Next.js (App Router) PWA where Class 6–10 NCERT students solve mathematics line-by-line on an **Interactive Step-by-Step Math Notebook**, catch mid-problem slips in real time with Socratic hints and **Riya (AI Classmate)**, clear **Playable 3-Day Spaced Rechecks**, track **NCERT Chapter Mastery**, and sync live to a role-protected **Teacher Misconception Heatmap**.

Recorded in [ADR-014-nextjs-class6-10-pwa-mvp.md](./docs/ADR-014-nextjs-class6-10-pwa-mvp.md).

## Quick Start

```bash
cd C:\Users\soham\pocket-master-mvp

# 1. Configure environment variables (AUTH_SECRET + GEMINI_API_KEY; optional Google OAuth keys)
cp .env.example .env

# 2. Install dependencies
npm install

# 3. Apply SQLite migrations and seed multi-grade Class 6–10 data + demo credentials
npm run seed

# 4. Build & start (or run `npm run dev` for development)
npm run build
npm start
```

Open:
- **Launcher:** `http://localhost:3000`
- **Sign In / Create Account:** `http://localhost:3000/login`, `http://localhost:3000/register`
- **Persistent Student Dashboard & Step-by-Step Math Notebook:** `http://localhost:3000/student` (`?notebook=<id>`)
- **Teacher Misconception Heatmap (Teacher Role Protected):** `http://localhost:3000/teacher`

### Seeded Demo Credentials (`npm run seed`)
- **Students (`S1`–`S28`):** Roll code `S17` (or `s17@pocketmaster.edu`), `S7` (or `s7@pocketmaster.edu`) • Password: `Student@123`
- **Teacher (`T1`):** `teacher@pocketmaster.edu` (or `T1`) • Password: `Teacher@123`
- **Teacher Registration Invite Code (local `.env`):** Set `TEACHER_INVITE_CODE` to protect new Teacher sign-ups from student self-escalation.

## Core Capabilities, Auth & Guardrails

- **Interactive Step-by-Step Math Notebook (`/api/notebooks`, `/api/notebooks/[id]/steps`, `/api/notebooks/[id]/next`):**
  - Ruled digital scratchpad where students solve any typed, photographed, chapter, or recheck problem line-by-line (`Step #01`, `Step #02`, ...) with KaTeX math preview, math keypad chips, and trilingual Web Speech (`en`, `hi`, `mr`).
  - **Hybrid Real-Time Step Verifier:** `<10 ms` zero-`eval()` symbolic fast-path for valid intermediate algebraic/rational expansions + `~1.1s` `gemini-3.5-flash-lite` verifier for multi-side equations and mid-problem slips.
  - **Mid-Problem Slip Catch + Live Teacher Sync:** Highlights the exact faulty line in amber with a Socratic micro-nudge (answer-leak protected), lets students edit/fix the line in place or open **Riya (Confused Classmate)** inline, and logs the misconception live to `/teacher`.
  - **1-Question Instant Adaptation (`~1.2s`):** Zero-slip solves automatically step up difficulty (`Easy → Medium → Hard → Boss`); slips generate a **Targeted Twin** testing that exact trap with fresh numbers.
- **Persistent Student Dashboard (`/api/dashboard`):**
  - Zero lost work on browser refresh (`?notebook=<id>` + SQLite persistence), **Continue Where You Left Off**, **Playable 3-Day Spaced Rechecks (`Due Now` & `Upcoming`)**, and **NCERT Chapter Mastery Radar**.
- **Authentication, RBAC & Privacy (`Auth.js v5` + Node `scrypt`):**
  - Supports **Google OAuth** and **Roll Code / Email + Password** credentials with strict anti-IDOR ownership checks across notebooks, sessions, and teacher analytics.
  - Uploaded photos (`<= 2 MB`, magic-byte verified) stay strictly in memory (`sessions.image_url` enforced `NULL` by SQL `CHECK`), and zero PII ever enters Gemini prompts.

## Verification Commands

```bash
npm run typecheck   # Strict TypeScript check
npm run lint        # ESLint Next.js Core Web Vitals + TypeScript
npm test            # All 9 Vitest suites (Notebook, Auth, RBAC, Ladder, Grader, Guardrails, E2E)
npm run seed        # Apply Prisma migrations & seed Class 6–10 data
npm run build       # Production Next.js build
```
