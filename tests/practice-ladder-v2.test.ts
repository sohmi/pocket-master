import { beforeAll, describe, expect, it, vi } from "vitest";
import { prisma } from "@/server/db/client";
import { runSeed } from "../prisma/seed";
import { analyzeQuestionDna } from "@/server/ai/question-analyzer";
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
  checkScaffoldStepAnswer,
  generateSimilarPracticeLadder,
  submitPracticeLadderAnswer,
} from "@/server/services/practice-ladder-service";

describe("Question DNA Analyzer (Pre-Prompt Enrichment for Gemini)", () => {
  it("accurately distinguishes HCF vs LCM, fraction operators (+,-,*,÷), variable letters, and identity signs", () => {
    const hcfDna = analyzeQuestionDna("Find the HCF of 24 and 36");
    expect(hcfDna.family).toBe("lcm_hcf");
    expect(hcfDna.subtype).toBe("hcf");
    expect(hcfDna.extractedNumbers).toEqual([24, 36]);

    const fracSubDna = analyzeQuestionDna("Compute 3/4 - 1/6");
    expect(fracSubDna.family).toBe("fractions");
    expect(fracSubDna.subtype).toBe("subtract");
    expect(fracSubDna.operator).toBe("-");

    const fracDivDna = analyzeQuestionDna("Divide 2/3 ÷ 1/4");
    expect(fracDivDna.family).toBe("fractions");
    expect(fracDivDna.subtype).toBe("divide");

    const algSubDna = analyzeQuestionDna("Expand (y - 4)^2");
    expect(algSubDna.family).toBe("algebraic_identities");
    expect(algSubDna.subtype).toBe("square_diff");
    expect(algSubDna.variable).toBe("y");
    expect(algSubDna.operator).toBe("-");

    const linVarDna = analyzeQuestionDna("Solve 5m - 12 = 18");
    expect(linVarDna.family).toBe("linear_equations");
    expect(linVarDna.variable).toBe("m");
    expect(linVarDna.operator).toBe("-");
  });
});

describe("Guided Easy Scaffolding, Trap-Catcher Diagnosis & Adaptive Step-Up/Step-Down (v2)", () => {
  beforeAll(async () => {
    process.env.SEED_RESET = "true";
    await runSeed(prisma);
  });

  it("checks Easy scaffold steps server-side without leaking answers, catches classic misconception traps, and awards adaptive nudges", async () => {
    const s17 = await prisma.user.findUniqueOrThrow({ where: { code: "S17" } });

    const { practiceSet } = await generateSimilarPracticeLadder({
      studentId: s17.id,
      sourceQuestion: "Expand (y - 4)^2",
      language: "en",
    });

    expect(practiceSet.questions).toHaveLength(4);
    expect(practiceSet.maxStars).toBe(10);
    expect(practiceSet.dna.variable).toBe("y");
    expect(practiceSet.dna.subtype).toBe("square_diff");

    const easyQ = practiceSet.questions[0]!;
    expect(easyQ.scaffold_steps.length).toBeGreaterThanOrEqual(2);
    expect("expected_answer" in easyQ.scaffold_steps[0]!).toBe(false);
    expect("trap_answers" in easyQ).toBe(false);

    // Check scaffold step 0 server-side
    const rawEasy = await prisma.practiceQuestion.findUniqueOrThrow({ where: { id: easyQ.id } });
    const rawScaffolds = JSON.parse(rawEasy.scaffold_steps_json) as Array<{
      expected_answer: string;
    }>;
    const stepPass = await checkScaffoldStepAnswer({
      studentId: s17.id,
      questionId: easyQ.id,
      stepIndex: 0,
      studentAnswer: rawScaffolds[0]!.expected_answer,
      language: "en",
    });
    expect(stepPass.correct).toBe(true);

    // Trap-Catcher on Medium question
    const medQ = practiceSet.questions[1]!;
    const rawMed = await prisma.practiceQuestion.findUniqueOrThrow({ where: { id: medQ.id } });
    const rawTraps = JSON.parse(rawMed.trap_answers_json) as Array<{
      wrong_answer: string;
      diagnosis: string;
    }>;
    expect(rawTraps.length).toBeGreaterThanOrEqual(1);

    const trapRes = await submitPracticeLadderAnswer({
      studentId: s17.id,
      questionId: medQ.id,
      studentAnswer: rawTraps[0]!.wrong_answer,
      language: "en",
    });
    expect(trapRes.correct).toBe(false);
    expect(trapRes.trapCaught?.matched).toBe(true);
    expect(trapRes.trapCaught?.diagnosis).toBeTruthy();

    // 2nd wrong attempt on Medium triggers adaptive "step_down_warmup" nudge
    const secondWrong = await submitPracticeLadderAnswer({
      studentId: s17.id,
      questionId: medQ.id,
      studentAnswer: "y^2 + 999",
      language: "en",
    });
    expect(secondWrong.adaptiveRecommendation).toBe("step_down_warmup");

    // Solve Hard on 1st attempt -> triggers "unlock_boss_hots" celebration
    const hardQ = practiceSet.questions[2]!;
    const rawHard = await prisma.practiceQuestion.findUniqueOrThrow({ where: { id: hardQ.id } });
    const hardFirstTry = await submitPracticeLadderAnswer({
      studentId: s17.id,
      questionId: hardQ.id,
      studentAnswer: rawHard.canonical_answer,
      language: "en",
    });
    expect(hardFirstTry.correct).toBe(true);
    expect(hardFirstTry.adaptiveRecommendation).toBe("unlock_boss_hots");
  });
});
