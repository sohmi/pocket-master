import { beforeAll, describe, expect, it, vi } from "vitest";
import { prisma } from "@/server/db/client";
import { runSeed } from "../prisma/seed";

const mockVerifyStepWithAi = vi.fn();
const mockBootstrapProblemWithAi = vi.fn();
const mockGenerateAdaptiveProblemWithAi = vi.fn();

vi.mock("@/server/ai/notebook-ai", () => ({
  bootstrapNotebookProblemWithAi: (...args: unknown[]) => mockBootstrapProblemWithAi(...args),
  verifyNotebookStepWithAi: (...args: unknown[]) => mockVerifyStepWithAi(...args),
  generateAdaptiveNextProblemWithAi: (...args: unknown[]) =>
    mockGenerateAdaptiveProblemWithAi(...args),
}));

import { submitPracticeLadderAnswer } from "@/server/services/practice-ladder-service";
import { submitPracticeProof } from "@/server/services/session-service";
import { submitNotebookStep } from "@/server/services/notebook-service";

describe("Phase 3 — Grading Correctness & Dispute Measurement", () => {
  beforeAll(async () => {
    process.env.SEED_RESET = "true";
    await runSeed(prisma);
  });

  describe("3.1 Independent LLM answer-key verification at problem creation", () => {
    it("passes matching answers, regenerates on mismatch, and rejects persistent mismatches", async () => {
      const mod = (await import("@/server/ai/answer-key-verifier")) as {
        generateAndVerifyProblem?: <
          T extends { problem_prompt: string; canonical_answer: string; answer_type: "rational" | "algebraic" | "roots" | "trig_exact" },
        >(params: {
          generate: (attempt: number) => Promise<T>;
          solveIndependently: (problemPrompt: string, answerType: T["answer_type"]) => Promise<string>;
          maxRegenerations?: number;
        }) => Promise<T>;
      };
      expect(typeof mod.generateAndVerifyProblem).toBe("function");

      // Case 1: Matching answers pass on attempt 1
      const genMatch = vi.fn().mockResolvedValue({
        problem_prompt: "Expand $(x + 3)^2$",
        canonical_answer: "x^2 + 6x + 9",
        answer_type: "algebraic" as const,
      });
      const solveMatch = vi.fn().mockResolvedValue("x^2 + 6x + 9");
      const ok1 = await mod.generateAndVerifyProblem!({
        generate: genMatch,
        solveIndependently: solveMatch,
      });
      expect(ok1.canonical_answer).toBe("x^2 + 6x + 9");
      expect(genMatch).toHaveBeenCalledTimes(1);
      expect(solveMatch).toHaveBeenCalledTimes(1);

      // Case 2: Mismatch triggers regeneration and succeeds when 2nd generation agrees
      const genRetry = vi
        .fn()
        .mockResolvedValueOnce({
          problem_prompt: "Compute $1/2 + 1/3$",
          canonical_answer: "2/5", // bad LLM key
          answer_type: "rational" as const,
        })
        .mockResolvedValueOnce({
          problem_prompt: "Compute $1/2 + 1/4$",
          canonical_answer: "3/4", // good LLM key
          answer_type: "rational" as const,
        });
      const solveRetry = vi
        .fn()
        .mockResolvedValueOnce("5/6") // disagrees with 2/5
        .mockResolvedValueOnce("3/4"); // agrees with 3/4
      const ok2 = await mod.generateAndVerifyProblem!({
        generate: genRetry,
        solveIndependently: solveRetry,
      });
      expect(ok2.canonical_answer).toBe("3/4");
      expect(genRetry).toHaveBeenCalledTimes(2);

      // Case 3: Persistent mismatch rejects with friendly error after max 2 regenerations (3 total attempts)
      const genBad = vi.fn().mockResolvedValue({
        problem_prompt: "Find LCM of 12 and 18",
        canonical_answer: "6",
        answer_type: "rational" as const,
      });
      const solveOther = vi.fn().mockResolvedValue("36");
      await expect(
        mod.generateAndVerifyProblem!({
          generate: genBad,
          solveIndependently: solveOther,
          maxRegenerations: 2,
        }),
      ).rejects.toThrow(/couldn't verify this problem/i);
      expect(genBad).toHaveBeenCalledTimes(3);
    });
  });

  describe("3.2 Shared simplified-form check across notebook, ladder, and prove-it paths", () => {
    it("rejects unexpanded (x+3)^2 and uncombined x^2+3x+3x+9 in all three paths and accepts x^2+6x+9, and rejects unreduced 2/4", async () => {
      const s17 = await prisma.user.findUniqueOrThrow({ where: { code: "S17" } });

      // 1. Notebook path
      const nb = await prisma.notebookProblem.create({
        data: {
          student_id: s17.id,
          grade_level: "Class 9",
          topic: "Algebraic Identities",
          difficulty: "easy",
          source_type: "custom",
          language: "en",
          problem_prompt: "Expand $(x + 3)^2$",
          canonical_answer: "x^2 + 6x + 9",
          answer_type: "algebraic",
          hint: "Multiply (x+3)(x+3)",
          status: "in_progress",
        },
      });
      const nbEcho = await submitNotebookStep({
        studentId: s17.id,
        notebookId: nb.id,
        stepNumber: 1,
        rawInput: "(x+3)^2",
        language: "en",
      });
      expect(nbEcho.step.verdict).toBe("valid_step");

      const nbUncombined = await submitNotebookStep({
        studentId: s17.id,
        notebookId: nb.id,
        stepNumber: 2,
        rawInput: "x^2+3x+3x+9",
        language: "en",
      });
      expect(nbUncombined.step.verdict).toBe("valid_step");

      const nbFinal = await submitNotebookStep({
        studentId: s17.id,
        notebookId: nb.id,
        stepNumber: 3,
        rawInput: "x^2+6x+9",
        language: "en",
      });
      expect(nbFinal.step.verdict).toBe("solved");

      // 2. Practice-ladder path
      const pSet = await prisma.practiceSet.create({
        data: {
          student_id: s17.id,
          source_question: "Expand (x+3)^2",
          grade_level: "Class 9",
          topic: "Algebraic Identities",
          misconception_slug: "drops_middle_term",
          misconception_label: "Drops 2ab term",
          language: "en",
        },
      });
      const pQ = await prisma.practiceQuestion.create({
        data: {
          set_id: pSet.id,
          level_order: 1,
          difficulty: "easy",
          title: "Expand",
          problem_prompt: "Expand $(x + 3)^2$",
          why_similar: "Same identity",
          hint: "Multiply terms",
          step_by_step_solution: "x^2 + 6x + 9",
          canonical_answer: "x^2 + 6x + 9",
          answer_type: "algebraic",
        },
      });

      const ladEcho = await submitPracticeLadderAnswer({
        studentId: s17.id,
        questionId: pQ.id,
        studentAnswer: "(x+3)^2",
        language: "en",
      });
      expect(ladEcho.correct).toBe(false);
      expect(ladEcho.feedback).toMatch(/simplify fully/i);

      const ladUncombined = await submitPracticeLadderAnswer({
        studentId: s17.id,
        questionId: pQ.id,
        studentAnswer: "x^2+3x+3x+9",
        language: "en",
      });
      expect(ladUncombined.correct).toBe(false);
      expect(ladUncombined.feedback).toMatch(/simplify fully/i);

      const ladFinal = await submitPracticeLadderAnswer({
        studentId: s17.id,
        questionId: pQ.id,
        studentAnswer: "x^2+6x+9",
        language: "en",
      });
      expect(ladFinal.correct).toBe(true);

      // 3. Prove-it path (session-service)
      const sess = await prisma.session.create({
        data: {
          student_id: s17.id,
          grade_level: "Class 9",
          topic: "Algebraic Identities",
          image_url: null,
          extracted_problem: "(x + 3)^2",
          first_wrong_step: "x^2 + 9",
          misconception_slug: "drops_middle_term",
          misconception_label: "Drops 2ab term",
          status: "proving",
          practice_problem: "Expand $(x + 3)^2$",
          practice_canonical_answer: "x^2 + 6x + 9",
          practice_answer_type: "algebraic",
          practice_hint: "Combine like terms",
        },
      });

      const proveEcho = await submitPracticeProof({
        sessionId: sess.id,
        studentAnswer: "(x+3)^2",
        language: "en",
      });
      expect(proveEcho.correct).toBe(false);
      expect(proveEcho.feedback).toMatch(/simplify fully/i);

      const proveUncombined = await submitPracticeProof({
        sessionId: sess.id,
        studentAnswer: "x^2+3x+3x+9",
        language: "en",
      });
      expect(proveUncombined.correct).toBe(false);

      const proveFinal = await submitPracticeProof({
        sessionId: sess.id,
        studentAnswer: "x^2+6x+9",
        language: "en",
      });
      expect(proveFinal.correct).toBe(true);

      // 4. Unreduced fraction 2/4 for "Simplify 4/8" is NOT final
      const fracQ = await prisma.practiceQuestion.create({
        data: {
          set_id: pSet.id,
          level_order: 2,
          difficulty: "medium",
          title: "Simplify fraction",
          problem_prompt: "Simplify $4/8$",
          why_similar: "Fraction reduction",
          hint: "Divide by GCD",
          step_by_step_solution: "1/2",
          canonical_answer: "1/2",
          answer_type: "rational",
        },
      });
      const unreduced = await submitPracticeLadderAnswer({
        studentId: s17.id,
        questionId: fracQ.id,
        studentAnswer: "2/4",
        language: "en",
      });
      expect(unreduced.correct).toBe(false);
      expect(unreduced.feedback).toMatch(/simplify fully/i);

      const reduced = await submitPracticeLadderAnswer({
        studentId: s17.id,
        questionId: fracQ.id,
        studentAnswer: "1/2",
        language: "en",
      });
      expect(reduced.correct).toBe(true);
    });
  });

  describe("3.3 Expression slip override and owner-only dispute endpoint", () => {
    it("overrides false AI slip on an equivalent expression line to valid_step, and enforces owner-only step disputes", async () => {
      const s17 = await prisma.user.findUniqueOrThrow({ where: { code: "S17" } });
      const s18 = await prisma.user.findUniqueOrThrow({ where: { code: "S18" } });

      // Create an expression notebook where fast-path returns null for an intermediate expression
      // (e.g., canonical_answer is "15" via a problem with a non-matching canonical or prior step equivalence)
      const nb = await prisma.notebookProblem.create({
        data: {
          student_id: s17.id,
          grade_level: "Class 7",
          topic: "Fractions",
          difficulty: "medium",
          source_type: "custom",
          language: "en",
          problem_prompt: "Compute $1/2 + 1/3$ then double it",
          canonical_answer: "5/3",
          answer_type: "rational",
          hint: "First add 1/2 + 1/3",
          status: "in_progress",
        },
      });

      // Step 1: student computes the sub-expression 3/6 + 2/6 -> AI marks valid_step
      mockVerifyStepWithAi.mockResolvedValueOnce({
        verdict: "valid_step",
        socratic_nudge: "Good common denominator for the first part!",
      });
      const step1 = await submitNotebookStep({
        studentId: s17.id,
        notebookId: nb.id,
        stepNumber: 1,
        rawInput: "3/6 + 2/6",
        language: "en",
      });
      expect(step1.step.verdict).toBe("valid_step");

      // Step 2: student writes equivalent expression 5/6, but AI mistakenly calls it a slip!
      mockVerifyStepWithAi.mockResolvedValueOnce({
        verdict: "slip",
        socratic_nudge: "Check your fraction addition.",
        misconception_slug: "adds_bottoms",
        misconception_label: "Adds bottoms",
      });
      const overridden = await submitNotebookStep({
        studentId: s17.id,
        notebookId: nb.id,
        stepNumber: 2,
        rawInput: "5/6",
        language: "en",
      });
      // Because 5/6 is value-equivalent to previous valid step 3/6 + 2/6, verdict must be overridden to valid_step!
      expect(overridden.step.verdict).toBe("valid_step");
      expect(overridden.notebook.slip_count).toBe(0);

      // Step 3: genuine slip (2/5) -> stays slip, then test owner-only dispute!
      mockVerifyStepWithAi.mockResolvedValueOnce({
        verdict: "slip",
        socratic_nudge: "Check your denominator!",
        misconception_slug: "adds_bottoms",
        misconception_label: "Adds bottoms",
      });
      const genuineSlip = await submitNotebookStep({
        studentId: s17.id,
        notebookId: nb.id,
        stepNumber: 3,
        rawInput: "2/5",
        language: "en",
      });
      expect(genuineSlip.step.verdict).toBe("slip");

      const nbService = (await import("@/server/services/notebook-service")) as {
        disputeNotebookStep?: (params: {
          studentId: string;
          notebookId: string;
          stepId: string;
        }) => Promise<{ step: { disputed?: boolean } }>;
      };
      expect(typeof nbService.disputeNotebookStep).toBe("function");

      // Another student (S18) gets 403
      await expect(
        nbService.disputeNotebookStep!({
          studentId: s18.id,
          notebookId: nb.id,
          stepId: genuineSlip.step.id,
        }),
      ).rejects.toMatchObject({ status: 403, code: "FORBIDDEN_SESSION_ACCESS" });

      // Owner (S17) can mark disputed = true
      const disputed = await nbService.disputeNotebookStep!({
        studentId: s17.id,
        notebookId: nb.id,
        stepId: genuineSlip.step.id,
      });
      expect(disputed.step.disputed).toBe(true);
    });
  });
});
