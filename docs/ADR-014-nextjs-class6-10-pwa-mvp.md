# ADR-014: Isolated Next.js Class 6–10 PWA MVP (`apps/web-mvp`) with Hybrid Deterministic Grading

- Status: accepted
- Date: 2026-12-19
- Deciders: owner, Antigravity
- Cross-references: `docs/SPEC.md` §1–§10, `ADR-002`, `ADR-003`, `ADR-006`, `ADR-013`

## Context
To deliver a self-contained, zero-config Class 6–10 NCERT mathematics PWA covering multimodal diagnosis, trilingual (`en`, `hi`, `mr`) Socratic classmate teaching with Web Speech voice support, spaced-repetition proving, and a live Teacher Misconception Heatmap—without disrupting ongoing FastAPI + Flutter work on `feat/mvp-2-backend-core`—we needed an isolated application root with explicit rules reconciling open-ended Class 6–10 curriculum breadth against Pocket Master's core privacy, guardrail, and grading non-negotiables.

## Options considered
1. Replace the repository root's FastAPI + Flutter + Firestore stack with Next.js + SQLite.
2. Adapt all Class 6–10 topics, Web Speech Marathi/Hindi flows, and SQLite relational tables into the existing Flutter + FastAPI codebase.
3. Create an isolated Next.js (App Router) + TypeScript + Prisma/SQLite PWA in `apps/web-mvp/` that enforces `ADR-002` in-memory-only photos, PII-free versioned prompts, synchronous classmate guardrails (with an explicit allowlist exception for the session's `first_wrong_step`), config-driven `@google/genai` model chains, and a two-tier Hybrid Deterministic-First Grader.

## Decision
We adopt **Option 3** in `apps/web-mvp/`:
1. **Strict Photo & PII Privacy (`ADR-002`, `AGENTS.md` #1, #5, #6):** Uploaded work images (`<= 2 MB`, magic-byte verified JPEG/PNG/WebP) are processed strictly in memory and never written to disk, logs, or database (`sessions.image_url` is always `null`). Prompt builders accept typed PII-free contexts (never `user.id`, `user.name`, or `class_name`), and `practice_canonical_answer` is stripped from all client-facing DTOs.
2. **Classmate Guardrails with Intentional Misconception Exception:** Every classmate turn passes synchronous answer-leak detection and inline arithmetic validation before returning or speaking via TTS, while explicitly permitting equations matching the session's `first_wrong_step` so the confused classmate can state and discuss the student's exact slip naturally.
3. **Two-Tier Hybrid Grading:** `math-grader.ts` serves as the fast, deterministic Tier-1 grader (zero `eval()`, supporting rationals, mixed numbers, Devanagari digits, percentages, ratios, algebraic polynomial expansions, equation root sets, and exact trig/surd expressions). Only when Tier-1 reports `UNPARSEABLE_NATURAL_LANGUAGE` (for example `"2 and 3"` or Hindi/Marathi word answers) does the server invoke a lightweight PII-free Gemini semantic equivalence check (with an offline word-number parser fallback when `GEMINI_API_KEY` is unset).
4. **Config-Driven Models & Graceful Resilience (`ADR-003`):** Model IDs are loaded from environment configuration (defaulting to `gemini-2.5-flash` with fallback chain) via `@google/genai`, backed by a transparent local demo fallback engine when `GEMINI_API_KEY` is missing or rate-limited.

## Consequences
- Easier: zero-config `npm install && npm run seed && npm run dev` inside `apps/web-mvp/` while `python scripts/verify.py t6` and existing FastAPI/Flutter packages remain completely unaffected.
- Harder: maintains a separate TypeScript domain module (`src/server/`) alongside the Python backend until/unless unified post-MVP.
- Test/revisit: covered by Vitest TDD suites (`math-grader.test.ts`, `guardrails-and-pii.test.ts`, `photo-memory-only.test.ts`, `e2e-flow-and-heatmap.test.ts`).
