import { beforeAll, describe, expect, it, vi } from "vitest";
import { prisma } from "@/server/db/client";
import { runSeed } from "../prisma/seed";

vi.mock("@/server/ai/gemini-service", () => {
  let turnCounter = 0;
  return {
    diagnoseStudentWork: vi.fn().mockResolvedValue({
      aiMode: "gemini",
      diagnosis: {
        grade_level: "Class 9",
        topic: "Algebraic Identities",
        extracted_problem: "(x + 3)^2",
        student_steps: ["(x + 3)^2", "= x^2 + 3^2", "= x^2 + 9"],
        first_wrong_step: "= x^2 + 3^2",
        misconception_slug: "drops_middle_term",
        misconception_label: "Drops 2ab term",
        friendly_summary: "Squaring (x + 3) means multiplying (x + 3)(x + 3)!",
        classmate_opening: "Wait, so $(x + 3)^2 = x^2 + 9$, right? I just squared both terms!",
      },
    }),
    generateClassmateTurn: vi.fn().mockImplementation(async () => {
      turnCounter += 1;
      if (turnCounter < 2) {
        return {
          aiMode: "gemini",
          turn: {
            reply: "Oh! When we expand $(x + 3)(x + 3)$, where does the middle $6x$ come from?",
            clarity_delta: 1,
            mastery_unlocked: false,
          },
        };
      }
      // Tests single-call merged next_practice optimization!
      return {
        aiMode: "gemini",
        turn: {
          reply: "Lightbulb moment—adding $3x + 3x$ creates the $6x$ middle term! Ready to prove it?",
          clarity_delta: 2,
          mastery_unlocked: true,
          next_practice: {
            problem_prompt: "Expand $(x + 5)^2$ completely.",
            canonical_answer: "x^2 + 10x + 25",
            answer_type: "algebraic",
            hint: "Use $(a + b)^2 = a^2 + 2ab + b^2$.",
          },
        },
      };
    }),
    generateFreshPracticeProblem: vi.fn(),
    verifySemanticEquivalence: vi.fn().mockResolvedValue({
      equivalent: false,
      explanation: "Not equivalent",
    }),
  };
});

import {
  createDiagnosisSession,
  handleClassmateTurn,
  submitPracticeProof,
} from "@/server/services/session-service";
import { getTeacherHeatmapData } from "@/server/services/heatmap-service";

describe("End-to-End Student -> Classmate -> Practice Proof -> Live Teacher Heatmap", () => {
  beforeAll(async () => {
    process.env.SEED_RESET = "true";
    await runSeed(prisma);
  });

  it("completes a full Class 9 Algebra journey using single-call unlock, enforces null image_url & stripped answer keys, and updates heatmap live", async () => {
    const t1 = await prisma.user.findUniqueOrThrow({ where: { code: "T1" } });
    const beforeHeatmap = await getTeacherHeatmapData({
      teacherId: t1.id,
      grade: "Class 9",
      topic: "Algebraic Identities",
    });

    const targetStudent = await prisma.user.findFirstOrThrow({
      where: { code: "S21" },
    });

    const fakeJpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46]);

    // 1. Photo + Text Diagnosis
    const created = await createDiagnosisSession({
      studentId: targetStudent.id,
      language: "en",
      workText: "Expand (x + 3)^2 = x^2 + 9",
      imageBytes: fakeJpeg,
      imageMimeType: "image/jpeg",
    });

    expect(created.session.status).toBe("teaching");
    expect(created.session.grade_level).toBe("Class 9");
    expect(created.session.topic).toBe("Algebraic Identities");
    expect(created.session.misconception_slug).toBe("drops_middle_term");
    expect(created.session.used_ai_fallback).toBe(false);
    expect("practice_canonical_answer" in created.session).toBe(false);

    const rawDbRow = await prisma.session.findUniqueOrThrow({
      where: { id: created.session.id },
    });
    expect(rawDbRow.image_url).toBeNull();

    // 2. Classmate Teaching Chat -> unlocks mastery + practice in single call
    const turn1 = await handleClassmateTurn({
      sessionId: created.session.id,
      studentMessage: "When we square (x + 3), it means multiplying (x + 3)(x + 3).",
      language: "en",
    });
    expect(turn1.masteryUnlocked).toBe(false);

    const turn2 = await handleClassmateTurn({
      sessionId: created.session.id,
      studentMessage: "FOIL gives x^2 + 3x + 3x + 9 = x^2 + 6x + 9!",
      language: "en",
    });

    expect(turn2.masteryUnlocked).toBe(true);
    expect(turn2.session.status).toBe("proving");
    expect(turn2.session.practice_problem).toBe("Expand $(x + 5)^2$ completely.");
    expect("practice_canonical_answer" in turn2.session).toBe(false);

    // 3. Prove It Twice — deterministic grading
    const wrongAttempt = await submitPracticeProof({
      sessionId: created.session.id,
      studentAnswer: "x^2 + 25",
      language: "en",
    });
    expect(wrongAttempt.correct).toBe(false);
    expect(wrongAttempt.session.status).toBe("proving");

    const rightAttempt = await submitPracticeProof({
      sessionId: created.session.id,
      studentAnswer: "x^2 + 10x + 25",
      language: "en",
    });
    expect(rightAttempt.correct).toBe(true);
    expect(rightAttempt.session.status).toBe("completed");
    expect(rightAttempt.session.recheck_due_at).toBeTruthy();

    const dueMs = new Date(rightAttempt.session.recheck_due_at!).getTime() - Date.now();
    expect(dueMs).toBeGreaterThan(2.9 * 24 * 60 * 60 * 1000);
    expect(dueMs).toBeLessThan(3.1 * 24 * 60 * 60 * 1000);

    // 4. Verify live update on Teacher Heatmap for Class 9 + Algebraic Identities
    const afterHeatmap = await getTeacherHeatmapData({
      teacherId: t1.id,
      grade: "Class 9",
      topic: "Algebraic Identities",
    });

    const beforeRow = beforeHeatmap.rows.find((r) => r.studentCode === "S21");
    const afterRow = afterHeatmap.rows.find((r) => r.studentCode === "S21");
    const beforeDrops = beforeRow?.cells.find((c) => c.label === "Drops 2ab term")?.count ?? 0;
    const afterDrops = afterRow?.cells.find((c) => c.label === "Drops 2ab term")?.count ?? 0;

    expect(afterDrops).toBe(beforeDrops + 1);
    const cellDetail = afterRow?.cells.find((c) => c.label === "Drops 2ab term");
    expect(cellDetail?.latestSession?.passedClassmate).toBe(true);
  });
});
