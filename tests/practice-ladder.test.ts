import { beforeAll, describe, expect, it, vi } from "vitest";
import { prisma } from "@/server/db/client";
import { runSeed } from "../prisma/seed";
import { generateParametricSimilarLadder } from "@/server/ai/parametric-generator";

vi.mock("@/server/ai/gemini-service", () => ({
  generateSimilarLadderWithAi: vi.fn().mockImplementation(async (params) => ({
    ladder: generateParametricSimilarLadder(params),
    aiMode: "gemini",
  })),
  verifySemanticEquivalence: vi.fn().mockResolvedValue({
    equivalent: false,
    explanation: "Not equivalent",
  }),
}));

import {
  generateSimilarPracticeLadder,
  revealPracticeSolution,
  submitPracticeLadderAnswer,
} from "@/server/services/practice-ladder-service";

describe("Practice Ladder Persistence, Server-Only Secrets, Anti-IDOR, and Progression", () => {
  beforeAll(async () => {
    process.env.SEED_RESET = "true";
    await runSeed(prisma);
  });

  it("creates an Easy -> Medium -> Hard -> Boss set, hides answers/solutions until solved, blocks IDOR, and awards 10/10 stars", async () => {
    const s17 = await prisma.user.findUniqueOrThrow({ where: { code: "S17" } });
    const s18 = await prisma.user.findUniqueOrThrow({ where: { code: "S18" } });

    const created = await generateSimilarPracticeLadder({
      studentId: s17.id,
      sourceQuestion: "Expand (x + 3)^2 = x^2 + 9",
      language: "en",
    });

    expect(created.practiceSet.questions).toHaveLength(4);
    expect(created.practiceSet.topic).toBe("Algebraic Identities");
    expect(created.practiceSet.ai_mode).toBe("gemini");
    expect(created.practiceSet.earnedStars).toBe(0);
    expect(created.practiceSet.maxStars).toBe(10);

    // Server-only canonical_answer and pending step_by_step_solution must NOT leak to client
    const easyQ = created.practiceSet.questions[0]!;
    expect("canonical_answer" in easyQ).toBe(false);
    expect(easyQ.step_by_step_solution).toBeNull();

    // Anti-IDOR: Student S18 cannot submit answers on Student S17's practice set
    await expect(
      submitPracticeLadderAnswer({
        studentId: s18.id,
        questionId: easyQ.id,
        studentAnswer: "x^2 + 4x + 4",
        language: "en",
      }),
    ).rejects.toMatchObject({ status: 403, code: "FORBIDDEN_SESSION_ACCESS" });

    // Reveal solution requires at least 2 attempts first
    await expect(
      revealPracticeSolution({
        studentId: s17.id,
        questionId: easyQ.id,
      }),
    ).rejects.toMatchObject({ status: 400, code: "ATTEMPTS_REQUIRED" });

    // Wrong answer increments attempts and keeps solution hidden
    const wrong = await submitPracticeLadderAnswer({
      studentId: s17.id,
      questionId: easyQ.id,
      studentAnswer: "x^2 + 999",
      language: "en",
    });
    expect(wrong.correct).toBe(false);
    expect(wrong.question.attempts).toBe(1);
    expect(wrong.question.step_by_step_solution).toBeNull();

    // Solve all 4 levels (1 + 2 + 3 + 4 = 10/10 stars)
    const rawQuestions = await prisma.practiceQuestion.findMany({
      where: { set_id: created.practiceSet.id },
      orderBy: { level_order: "asc" },
    });

    let lastResult;
    for (const rq of rawQuestions) {
      lastResult = await submitPracticeLadderAnswer({
        studentId: s17.id,
        questionId: rq.id,
        studentAnswer: rq.canonical_answer,
        language: "en",
      });
      expect(lastResult.correct).toBe(true);
      expect(lastResult.question.status).toBe("solved");
      expect(lastResult.question.step_by_step_solution).toBeTruthy();
    }

    expect(lastResult?.practiceSet.earnedStars).toBe(10);
    expect(lastResult?.practiceSet.completedCount).toBe(4);
  });
});
