# ADR-014: Standalone Next.js Class 6–10 PWA MVP with Hybrid Deterministic Grading

- Status: accepted (updated in Phase 2 hardening)
- Date: 2026-12-20
- Deciders: owner, Antigravity
- Cross-references: `README.md`, `prisma/schema.prisma`, `src/lib/env.ts`

## Context
Pocket Master is a standalone Class 6–10 NCERT mathematics web application (Next.js App Router, TypeScript, Prisma + PostgreSQL, Auth.js v5, `@google/genai`) covering an Interactive Step-by-Step Math Notebook, trilingual (`en`, `hi`, `mr`) Socratic classmate teaching with Web Speech voice support, playable 3-day spaced rechecks, NCERT chapter mastery tracking, and a live Teacher Misconception Heatmap.

## Decision
1. **Strict Photo & PII Privacy:** Uploaded work images (`<= 2 MB`, magic-byte verified JPEG/PNG/WebP) are processed strictly in memory and never written to disk, logs, or database (`sessions.image_url` is enforced `NULL` by a PostgreSQL `CHECK ("image_url" IS NULL)` constraint). Prompt builders reject PII fields (`student_id`, `name`, `class_name`, `email`, `password_hash`), and `canonical_answer` is stripped from all client-facing DTOs.
2. **Classmate Guardrails with Intentional Misconception Exception:** Every classmate reply and step-slip nudge passes synchronous answer-leak detection and inline arithmetic validation, while explicitly permitting equations matching the session's `first_wrong_step` so the confused classmate can discuss the student's slip naturally.
3. **Two-Tier Hybrid Grading & Deterministic Chapter Practice:** `math-grader.ts` serves as the fast, deterministic Tier-1 grader (zero `eval()`, supporting rationals, mixed numbers, Devanagari digits, percentages, ratios, algebraic polynomial expansions, equation root sets, and exact trig/surd expressions). NCERT chapter/difficulty drills (without custom typed text or photos) are generated deterministically via `parametric-generator.ts` with zero AI calls.
4. **Config-Driven Live-Only Gemini Execution:** Model IDs are loaded strictly from environment configuration (`GEMINI_DIAGNOSIS_MODEL` defaulting to `gemini-3.8-flash`, `GEMINI_CHAT_MODEL` and `GEMINI_GRADING_FALLBACK_MODEL` defaulting to `gemini-3.5-flash-lite`, with configurable `GEMINI_FALLBACK_MODELS`). There is **no** hardcoded/fake AI fallback engine: when `GEMINI_API_KEY` is missing, AI-backed endpoints fail fast with `503 GEMINI_API_KEY_MISSING`, while live calls are protected by an in-process concurrency limiter (`GEMINI_MAX_CONCURRENCY`), 429 exponential backoff with jitter (`Retry-After` aware), and a bounded 24-hour bootstrap cache.

## Consequences
- Easier: predictable, honest AI failures (never fabricated math explanations), zero-cost deterministic chapter practice, and Cloud Run + PostgreSQL deployment readiness.
- Harder: typed/photographed custom problems, non-trivial equation steps, and classmate conversations require a valid `GEMINI_API_KEY`.
- Verification: covered by Vitest TDD suites under `tests/` running against an isolated PostgreSQL `TEST_DATABASE_URL`.
