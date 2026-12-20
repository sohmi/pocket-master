import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  diagnoseStudentWork,
  generateClassmateTurn,
  generateFreshPracticeProblem,
  generateSimilarLadderWithAi,
  verifySemanticEquivalence,
} from "@/server/ai/gemini-service";

describe("Strict Live-LLM Policy (Zero Hardcoded AI Fallback Responses)", () => {
  const originalKey = process.env.GEMINI_API_KEY;

  beforeEach(() => {
    process.env.GEMINI_API_KEY = "";
  });

  afterEach(() => {
    process.env.GEMINI_API_KEY = originalKey ?? "";
  });

  it("fails fast with 503 GEMINI_API_KEY_MISSING across every AI function instead of returning hardcoded responses", async () => {
    await expect(
      diagnoseStudentWork({ language: "en", typedWork: "1/2 + 1/3 = 2/5" }),
    ).rejects.toMatchObject({ status: 503, code: "GEMINI_API_KEY_MISSING" });

    await expect(
      generateClassmateTurn({
        language: "en",
        gradeLevel: "Class 7",
        topic: "Fractions",
        extractedProblem: "1/2 + 1/3",
        firstWrongStep: "2/5",
        misconceptionSlug: "adds_bottoms",
        clarityScore: 0,
        history: [{ sender: "student", content: "Use common denominator 6" }],
      }),
    ).rejects.toMatchObject({ status: 503, code: "GEMINI_API_KEY_MISSING" });

    await expect(
      generateFreshPracticeProblem({
        language: "en",
        gradeLevel: "Class 7",
        topic: "Fractions",
        extractedProblem: "1/2 + 1/3",
        misconceptionSlug: "adds_bottoms",
      }),
    ).rejects.toMatchObject({ status: 503, code: "GEMINI_API_KEY_MISSING" });

    await expect(
      verifySemanticEquivalence({
        problem: "Solve x^2 - 5x + 6 = 0",
        studentAnswer: "two and three",
        canonicalAnswer: "2, 3",
        answerType: "roots",
        language: "en",
      }),
    ).rejects.toMatchObject({ status: 503, code: "GEMINI_API_KEY_MISSING" });

    await expect(
      generateSimilarLadderWithAi({
        sourceQuestion: "Expand (x + 3)^2",
        language: "en",
        variationSeed: 1,
      }),
    ).rejects.toMatchObject({ status: 503, code: "GEMINI_API_KEY_MISSING" });
  });
});
