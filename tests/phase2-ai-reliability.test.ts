import fs from "node:fs";
import path from "node:path";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { prisma } from "@/server/db/client";
import { gradeMathAnswer } from "@/server/grading/math-grader";
import { createNotebookProblem } from "@/server/services/notebook-service";
import type { PracticeAnswerType } from "@/server/validation/schemas";
import { runSeed } from "../prisma/seed";

describe("Phase 2 — AI Layer Reliability", () => {
  const savedEnv = { ...process.env };

  beforeAll(async () => {
    process.env.SEED_RESET = "true";
    await runSeed(prisma);
  });

  afterEach(() => {
    for (const key of Object.keys(process.env)) {
      if (!(key in savedEnv)) {
        delete process.env[key];
      }
    }
    Object.assign(process.env, savedEnv);
  });

  describe("2.1 Docs and i18n reflect live-only AI behaviour accurately", () => {
    it("removes stale fallbackModeNotice, apps/web-mvp, docs/SPEC.md, and gemini-2.5-flash references", () => {
      const i18nSource = fs.readFileSync(
        path.resolve(process.cwd(), "src/lib/i18n.ts"),
        "utf8",
      );
      expect(i18nSource).not.toContain("fallbackModeNotice");

      const adrSource = fs.readFileSync(
        path.resolve(process.cwd(), "docs/ADR-014-nextjs-class6-10-pwa-mvp.md"),
        "utf8",
      );
      expect(adrSource).not.toContain("apps/web-mvp");
      expect(adrSource).not.toContain("docs/SPEC.md");
      expect(adrSource).not.toContain("gemini-2.5-flash");
      expect(adrSource).not.toMatch(/local demo fallback engine/i);
      expect(adrSource).toContain("gemini-3.8-flash");
    });
  });

  describe("2.2 Chapter problems run deterministically with zero AI calls", () => {
    it("creates a gradable chapter notebook even when GEMINI_API_KEY is empty", async () => {
      process.env.GEMINI_API_KEY = "";
      const s7 = await prisma.user.findUniqueOrThrow({ where: { code: "S7" } });

      const nb = await createNotebookProblem({
        studentId: s7.id,
        gradeHint: "Class 7",
        topicHint: "Fractions",
        difficultyHint: "medium",
        language: "en",
      });

      expect(nb.source_type).toBe("chapter");
      expect(nb.difficulty).toBe("medium");
      expect(nb.problem_prompt.length).toBeGreaterThan(3);

      const stored = await prisma.notebookProblem.findUniqueOrThrow({ where: { id: nb.id } });
      expect(stored.canonical_answer.length).toBeGreaterThan(0);
      const check = gradeMathAnswer(
        stored.canonical_answer,
        stored.canonical_answer,
        stored.answer_type as PracticeAnswerType,
      );
      expect(check.correct).toBe(true);
    });
  });

  describe("2.3 Concurrency limiter, 429 exponential backoff, and 24h bootstrap cache", () => {
    it("caps concurrent Gemini executions to configured maxConcurrency", async () => {
      const mod = (await import("@/server/ai/ai-runtime")) as {
        createConcurrencyLimiter?: (maxConcurrency: number) => <T>(fn: () => Promise<T>) => Promise<T>;
      };
      expect(typeof mod.createConcurrencyLimiter).toBe("function");

      const runLimited = mod.createConcurrencyLimiter!(2);
      let active = 0;
      let peak = 0;

      const tasks = Array.from({ length: 6 }, () =>
        runLimited(async () => {
          active += 1;
          peak = Math.max(peak, active);
          await new Promise((r) => setTimeout(r, 15));
          active -= 1;
          return true;
        }),
      );

      await Promise.all(tasks);
      expect(peak).toBe(2);
    });

    it("retries 429 with backoff (respecting Retry-After) then surfaces AI_RATE_LIMITED", async () => {
      const mod = (await import("@/server/ai/ai-runtime")) as {
        runWithRateLimitBackoff?: <T>(
          fn: () => Promise<T>,
          opts?: { maxRetries?: number; baseDelayMs?: number; sleepFn?: (ms: number) => Promise<void> },
        ) => Promise<T>;
      };
      expect(typeof mod.runWithRateLimitBackoff).toBe("function");

      const delays: number[] = [];
      let calls = 0;
      const err429 = Object.assign(new Error("429 RESOURCE_EXHAUSTED"), {
        status: 429,
        retryAfterSeconds: 2,
      });

      await expect(
        mod.runWithRateLimitBackoff!(
          async () => {
            calls += 1;
            throw err429;
          },
          {
            maxRetries: 2,
            baseDelayMs: 50,
            sleepFn: async (ms) => {
              delays.push(ms);
            },
          },
        ),
      ).rejects.toMatchObject({ status: 429, code: "AI_RATE_LIMITED" });

      expect(calls).toBe(3); // initial attempt + 2 retries
      expect(delays).toEqual([2000, 2000]); // respected Retry-After: 2s
    });

    it("serves repeated normalized bootstrap prompts from 24h cache with zero AI calls", async () => {
      const mod = (await import("@/server/ai/ai-runtime")) as {
        createBootstrapCache?: <T>(opts?: { ttlMs?: number; maxEntries?: number }) => {
          get: (key: string, nowMs?: number) => T | undefined;
          set: (key: string, value: T, nowMs?: number) => void;
          buildKey: (rawPrompt: string, grade: string, language: string) => string;
          size: () => number;
        };
      };
      expect(typeof mod.createBootstrapCache).toBe("function");

      const cache = mod.createBootstrapCache!<{ problem_prompt: string }>({
        ttlMs: 24 * 60 * 60 * 1000,
        maxEntries: 100,
      });
      const loader = vi.fn().mockResolvedValue({ problem_prompt: "Expand $(x + 3)^2$" });

      const k1 = cache.buildKey("  Expand   (x + 3)^2 ", "Class 9", "en");
      const k2 = cache.buildKey("expand (x + 3)^2", "Class 9", "en");
      expect(k1).toBe(k2);

      const t0 = 1_700_000_000_000;
      const first = cache.get(k1, t0) ?? (await loader());
      cache.set(k1, first, t0);

      const second = cache.get(k2, t0 + 60_000) ?? (await loader());
      expect(second).toEqual(first);
      expect(loader).toHaveBeenCalledTimes(1);

      // Expires after 24h
      expect(cache.get(k2, t0 + 24 * 60 * 60 * 1000 + 1)).toBeUndefined();
    });
  });
});
