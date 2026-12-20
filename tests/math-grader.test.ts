import { describe, expect, it, vi } from "vitest";
import {
  gradeAnswerWithHybridFallback,
  gradeMathAnswer,
} from "@/server/grading/math-grader";

describe("Tier-1 Deterministic Math Grader (Class 6–10)", () => {
  it("grades Class 6 LCM & HCF integers and Devanagari digits", () => {
    expect(gradeMathAnswer("36", "36", "rational")).toMatchObject({
      correct: true,
      tier: "deterministic",
      normalised: "36",
    });
    expect(gradeMathAnswer("३६", "36", "rational")).toMatchObject({
      correct: true,
      tier: "deterministic",
      normalised: "36",
    });
    expect(gradeMathAnswer("6", "36", "rational")).toMatchObject({
      correct: false,
      tier: "deterministic",
      reason: "WRONG_VALUE",
    });
  });

  it("grades Class 7 fractions, mixed numbers, decimals, ratios, and percentages", () => {
    expect(gradeMathAnswer("11/12", "11/12", "rational").correct).toBe(true);
    expect(gradeMathAnswer("22/24", "11/12", "rational").correct).toBe(true);
    expect(gradeMathAnswer("1 1/10", "11/10", "rational").correct).toBe(true);
    expect(gradeMathAnswer("११/१२", "11/12", "rational").correct).toBe(true);
    expect(gradeMathAnswer("0.75", "3/4", "rational").correct).toBe(true);
    expect(gradeMathAnswer("75%", "3/4", "rational").correct).toBe(true);
    expect(gradeMathAnswer("3:4", "3/4", "rational").correct).toBe(true);

    // Rejects naive denominator-addition and rounded non-terminating decimals
    expect(gradeMathAnswer("2/5", "5/6", "rational")).toMatchObject({
      correct: false,
      reason: "WRONG_VALUE",
    });
    expect(gradeMathAnswer("0.33", "1/3", "rational")).toMatchObject({
      correct: false,
      reason: "ROUNDED_DECIMAL",
    });
  });

  it("grades Class 8–9 algebraic expressions, identities, and linear equations", () => {
    expect(gradeMathAnswer("x^2 + 6x + 9", "x^2 + 6x + 9", "algebraic").correct).toBe(true);
    expect(gradeMathAnswer("9 + 6x + x^2", "x^2 + 6x + 9", "algebraic").correct).toBe(true);
    expect(gradeMathAnswer("x^2 + 3x + 3x + 9", "x^2 + 6x + 9", "algebraic").correct).toBe(true);
    expect(gradeMathAnswer("(x + 3)(x + 3)", "x^2 + 6x + 9", "algebraic").correct).toBe(true);
    expect(gradeMathAnswer("4a^2 + 4a + 1", "(2a + 1)^2", "algebraic").correct).toBe(true);

    // Rejects dropped middle 2ab term!
    expect(gradeMathAnswer("x^2 + 9", "x^2 + 6x + 9", "algebraic")).toMatchObject({
      correct: false,
      reason: "WRONG_VALUE",
    });

    // Linear equation with optional variable prefix
    expect(gradeMathAnswer("x = 4", "4", "rational").correct).toBe(true);
  });

  it("grades Class 10 quadratic root sets (order-independent) and exact trig/surds", () => {
    expect(gradeMathAnswer("2, 3", "2, 3", "roots").correct).toBe(true);
    expect(gradeMathAnswer("3, 2", "2, 3", "roots").correct).toBe(true);
    expect(gradeMathAnswer("x = -3, x = 3", "-3, 3", "roots").correct).toBe(true);
    // Missing negative root fails
    expect(gradeMathAnswer("3", "-3, 3", "roots")).toMatchObject({
      correct: false,
      reason: "WRONG_VALUE",
    });

    // Exact trig surd expressions
    expect(gradeMathAnswer("(1 + sqrt(3))/2", "(1 + sqrt(3))/2", "trig_exact").correct).toBe(true);
    expect(gradeMathAnswer("(√3 + 1) / 2", "(1 + sqrt(3))/2", "trig_exact").correct).toBe(true);
    expect(gradeMathAnswer("1/2 + √3/2", "(1 + sqrt(3))/2", "trig_exact").correct).toBe(true);
    expect(gradeMathAnswer("1", "(1 + sqrt(3))/2", "trig_exact").correct).toBe(false);
  });

  it("safely rejects division by zero, oversize payloads, and code-injection strings", () => {
    expect(gradeMathAnswer("5/0", "5", "rational").reason).toBe("DIVISION_BY_ZERO");
    expect(gradeMathAnswer("1/" + "9".repeat(100), "1/9", "rational").reason).toBe("INPUT_TOO_LONG");
    expect(
      gradeMathAnswer("process.exit(1); __import__('os')", "1/2", "rational").reason,
    ).toBe("INVALID_SYNTAX");
  });
});

describe("Tier-2 Hybrid Grading Fallback (Natural Language / Multilingual Words)", () => {
  it("falls back to semantic equivalence ONLY when Tier-1 reports unparseable natural language", async () => {
    const mockSemanticCheck = vi.fn().mockResolvedValue({
      equivalent: true,
      explanation: "Student wrote both roots 2 and 3 in words.",
    });

    // Natural language words -> triggers Tier-2 fallback
    const wordRes = await gradeAnswerWithHybridFallback({
      problem: "Solve x^2 - 5x + 6 = 0",
      studentAnswer: "x is 2 and 3",
      canonicalAnswer: "2, 3",
      answerType: "roots",
      language: "en",
      semanticChecker: mockSemanticCheck,
    });
    expect(wordRes.correct).toBe(true);
    expect(wordRes.tier).toBe("gemini_fallback");
    expect(mockSemanticCheck).toHaveBeenCalledTimes(1);

    // Clearly wrong symbolic math -> handled deterministically by Tier-1 with ZERO LLM calls
    mockSemanticCheck.mockClear();
    const wrongMathRes = await gradeAnswerWithHybridFallback({
      problem: "Compute 1/2 + 1/3",
      studentAnswer: "2/5",
      canonicalAnswer: "5/6",
      answerType: "rational",
      language: "en",
      semanticChecker: mockSemanticCheck,
    });
    expect(wrongMathRes.correct).toBe(false);
    expect(wrongMathRes.tier).toBe("deterministic");
    expect(mockSemanticCheck).not.toHaveBeenCalled();
  });

  it("supports Hindi and Marathi natural-language answers via hybrid fallback", async () => {
    const mockSemanticCheck = vi.fn().mockResolvedValue({
      equivalent: true,
      explanation: "Matches दोन आणि तीन (2 and 3).",
    });

    const mrRes = await gradeAnswerWithHybridFallback({
      problem: "Solve x^2 - 5x + 6 = 0",
      studentAnswer: "दोन आणि तीन",
      canonicalAnswer: "2, 3",
      answerType: "roots",
      language: "mr",
      semanticChecker: mockSemanticCheck,
    });
    expect(mrRes.correct).toBe(true);
    expect(mrRes.tier).toBe("gemini_fallback");
  });
});
