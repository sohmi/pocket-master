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

import {
  adaptNextNotebookProblem,
  createNotebookFromRecheck,
  createNotebookProblem,
  getNotebookForClient,
  getStudentDashboardData,
  submitNotebookStep,
} from "@/server/services/notebook-service";
import { getTeacherHeatmapData } from "@/server/services/heatmap-service";

describe("Interactive Step-by-Step Math Notebook & Persistent Student Dashboard", () => {
  beforeAll(async () => {
    process.env.SEED_RESET = "true";
    await runSeed(prisma);
  });

  it("handles <10ms symbolic intermediate steps, catches mid-problem slips into Teacher Heatmap, allows in-place step revision, and adapts next question", async () => {
    const s21 = await prisma.user.findUniqueOrThrow({ where: { code: "S21" } });
    const s22 = await prisma.user.findUniqueOrThrow({ where: { code: "S22" } });

    mockBootstrapProblemWithAi.mockResolvedValueOnce({
      grade_level: "Class 9",
      topic: "Algebraic Identities",
      difficulty: "easy",
      problem_prompt: "Expand $(x + 3)^2$",
      canonical_answer: "x^2 + 6x + 9",
      answer_type: "algebraic",
      hint: "Write $(x + 3)(x + 3)$ and multiply every pair of terms.",
    });

    // 1. Start notebook problem & verify persistence + stripped answer key
    const created = await createNotebookProblem({
      studentId: s21.id,
      rawPrompt: "Expand (x + 3)^2",
      language: "en",
    });

    expect(created.status).toBe("in_progress");
    expect("canonical_answer" in created).toBe(false);

    // Anti-IDOR check: S22 cannot read S21's notebook
    await expect(
      getNotebookForClient(created.id, { id: s22.id, role: "student" }),
    ).rejects.toMatchObject({
      status: 403,
      code: "FORBIDDEN_SESSION_ACCESS",
    });

    // 2. Step 1: Valid intermediate algebraic expansion (0 LLM calls via symbolic fast-path!)
    mockVerifyStepWithAi.mockClear();
    const step1 = await submitNotebookStep({
      studentId: s21.id,
      notebookId: created.id,
      stepNumber: 1,
      rawInput: "x^2 + 3x + 3x + 9",
      language: "en",
    });
    expect(step1.step.verdict).toBe("valid_step");
    expect(step1.notebook.status).toBe("in_progress");
    expect(mockVerifyStepWithAi).not.toHaveBeenCalled();

    // 3. Step 2: Mid-problem slip! Student writes x^2 + 9
    mockVerifyStepWithAi.mockResolvedValueOnce({
      verdict: "slip",
      socratic_nudge:
        "Hold on—in Step 1 you had two $3x$ terms! What do you get when you combine $3x + 3x$?",
      misconception_slug: "drops_middle_term",
      misconception_label: "Drops 2ab term",
    });

    const t1 = await prisma.user.findUniqueOrThrow({ where: { code: "T1" } });
    const beforeHeatmap = await getTeacherHeatmapData({
      teacherId: t1.id,
      grade: "Class 9",
      topic: "Algebraic Identities",
    });
    const beforeCount =
      beforeHeatmap.rows
        .find((r) => r.studentCode === "S21")
        ?.cells.find((c) => c.label === "Drops 2ab term")?.count ?? 0;

    const slipRes = await submitNotebookStep({
      studentId: s21.id,
      notebookId: created.id,
      stepNumber: 2,
      rawInput: "x^2 + 9",
      language: "en",
    });

    expect(slipRes.step.verdict).toBe("slip");
    expect(slipRes.notebook.slip_count).toBe(1);
    expect(slipRes.step.feedback).not.toContain("6x + 9");

    // Verify slip was immediately synced to Teacher Heatmap!
    const midHeatmap = await getTeacherHeatmapData({
      teacherId: t1.id,
      grade: "Class 9",
      topic: "Algebraic Identities",
    });
    const midCount =
      midHeatmap.rows
        .find((r) => r.studentCode === "S21")
        ?.cells.find((c) => c.label === "Drops 2ab term")?.count ?? 0;
    expect(midCount).toBe(beforeCount + 1);

    // 4. Student edits Step 2 in place to fix the slip -> instant deterministic "solved"!
    const fixedStep2 = await submitNotebookStep({
      studentId: s21.id,
      notebookId: created.id,
      stepNumber: 2,
      rawInput: "x^2 + 6x + 9",
      language: "en",
    });
    expect(fixedStep2.step.verdict).toBe("solved");
    expect(fixedStep2.notebook.status).toBe("solved");
    expect(fixedStep2.adaptationPreview.mode).toBe("targeted_twin");

    // Reloading persisted notebook returns both steps intact
    const reloaded = await getNotebookForClient(created.id, { id: s21.id, role: "student" });
    expect(reloaded.steps).toHaveLength(2);
    expect(reloaded.status).toBe("solved");

    // 5. Adapt Next Question: because slip_count === 1, generates a targeted twin on drops_middle_term!
    mockGenerateAdaptiveProblemWithAi.mockResolvedValueOnce({
      grade_level: "Class 9",
      topic: "Algebraic Identities",
      difficulty: "easy",
      problem_prompt: "Expand $(x + 4)^2$",
      canonical_answer: "x^2 + 8x + 16",
      answer_type: "algebraic",
      hint: "Don't forget $2 \\cdot x \\cdot 4$ in the middle!",
    });

    const twinNotebook = await adaptNextNotebookProblem({
      studentId: s21.id,
      completedNotebookId: created.id,
      language: "en",
    });
    expect(twinNotebook.source_type).toBe("adaptive");
    expect(twinNotebook.target_misconception_slug).toBe("drops_middle_term");

    // Solve twin with ZERO slips -> next adaptation levels up difficulty ("easy" -> "medium")!
    const cleanSolve = await submitNotebookStep({
      studentId: s21.id,
      notebookId: twinNotebook.id,
      stepNumber: 1,
      rawInput: "x^2 + 8x + 16",
      language: "en",
    });
    expect(cleanSolve.notebook.status).toBe("solved");
    expect(cleanSolve.notebook.slip_count).toBe(0);
    expect(cleanSolve.adaptationPreview.mode).toBe("level_up");
    expect(cleanSolve.adaptationPreview.nextDifficulty).toBe("medium");
  });

  it("loads Persistent Student Dashboard with NCERT Chapter Mastery and clears playable 3-Day Rechecks on solve", async () => {
    const s17 = await prisma.user.findUniqueOrThrow({ where: { code: "S17" } });

    // Force one of S17's completed sessions to be due RIGHT NOW
    const targetSession = await prisma.session.findFirstOrThrow({
      where: { student_id: s17.id, status: "completed" },
    });
    await prisma.session.update({
      where: { id: targetSession.id },
      data: {
        recheck_due_at: new Date(Date.now() - 3600_000),
        recheck_completed_at: null,
        practice_problem: "Expand $(x + 5)^2$",
        practice_canonical_answer: "x^2 + 10x + 25",
        practice_answer_type: "algebraic",
      },
    });

    const dashBefore = await getStudentDashboardData(s17.id);
    expect(dashBefore.chapterMastery.length).toBeGreaterThan(0);
    expect(dashBefore.dueRechecks.some((r) => r.sessionId === targetSession.id)).toBe(true);

    // Launch playable 3-day recheck into Interactive Notebook & solve cleanly!
    const recheckNotebook = await createNotebookFromRecheck({
      studentId: s17.id,
      sessionId: targetSession.id,
      language: "en",
    });
    expect(recheckNotebook.source_type).toBe("recheck");

    const solvedRecheck = await submitNotebookStep({
      studentId: s17.id,
      notebookId: recheckNotebook.id,
      stepNumber: 1,
      rawInput: "x^2 + 10x + 25",
      language: "en",
    });
    expect(solvedRecheck.notebook.status).toBe("solved");

    const dashAfter = await getStudentDashboardData(s17.id);
    expect(dashAfter.dueRechecks.some((r) => r.sessionId === targetSession.id)).toBe(false);
  });
});
