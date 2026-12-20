import type { NotebookProblem, NotebookStep } from "@prisma/client";
import { AppError } from "@/lib/errors";
import type { SupportedLanguage } from "@/lib/samples";
import {
  bootstrapNotebookProblemWithAi,
  generateAdaptiveNextProblemWithAi,
  verifyNotebookStepWithAi,
} from "@/server/ai/notebook-ai";
import { generateParametricSimilarLadder } from "@/server/ai/parametric-generator";
import { assertSessionOwnership, type AuthenticatedUser } from "@/server/auth/auth-service";
import { prisma } from "@/server/db/client";
import { gradeMathAnswer } from "@/server/grading/math-grader";
import { checkSimplifiedForm } from "@/server/grading/simplified-form";
import { validateClassmateReply } from "@/server/guardrails/classmate-guardrails";
import {
  validateUploadedImageBytes,
  type PracticeAnswerType,
} from "@/server/validation/schemas";

export type NotebookDifficulty = "easy" | "medium" | "hard" | "boss";

export interface ClientNotebookStepDto {
  id: string;
  step_number: number;
  raw_input: string;
  verdict: "valid_step" | "solved" | "slip";
  feedback: string;
  misconception_slug: string | null;
  misconception_label: string | null;
  disputed: boolean;
  updated_at: string;
}

export interface ClientNotebookDto {
  id: string;
  student_id: string;
  linked_session_id: string | null;
  recheck_source_session_id: string | null;
  grade_level: string;
  topic: string;
  difficulty: NotebookDifficulty;
  source_type: "custom" | "chapter" | "recheck" | "adaptive";
  language: SupportedLanguage;
  problem_prompt: string;
  hint: string;
  target_misconception_slug: string | null;
  status: "in_progress" | "solved";
  slip_count: number;
  solved_at: string | null;
  updated_at: string;
  steps: ClientNotebookStepDto[];
  // canonical_answer and answer_type are strictly omitted!
}

export interface AdaptationPreview {
  mode: "level_up" | "targeted_twin";
  nextDifficulty: NotebookDifficulty;
  headline: string;
  subtext: string;
}

export interface ChapterMasteryItem {
  topic: string;
  gradeLevel: string;
  solvedCount: number;
  cleanSolveCount: number;
  slipCount: number;
  masteryPct: number;
  recommendedDifficulty: NotebookDifficulty;
  needsAttention: boolean;
}

export interface PlayableRecheckItem {
  sessionId: string;
  topic: string;
  gradeLevel: string;
  misconceptionLabel: string;
  extractedProblem: string;
  recheckDueAt: string;
  isDueNow: boolean;
}

export interface StudentDashboardDto {
  stats: {
    totalSolved: number;
    cleanZeroSlipSolves: number;
    activeCount: number;
    dueRechecksCount: number;
  };
  activeNotebooks: ClientNotebookDto[];
  dueRechecks: PlayableRecheckItem[];
  upcomingRechecks: PlayableRecheckItem[];
  chapterMastery: ChapterMasteryItem[];
  recentSolved: ClientNotebookDto[];
}

function nextHigherDifficulty(d: NotebookDifficulty): NotebookDifficulty {
  if (d === "easy") return "medium";
  if (d === "medium") return "hard";
  return "boss";
}

export function buildAdaptationPreview(
  difficulty: NotebookDifficulty,
  slipCount: number,
): AdaptationPreview {
  if (slipCount === 0) {
    const nextDiff = nextHigherDifficulty(difficulty);
    return {
      mode: "level_up",
      nextDifficulty: nextDiff,
      headline:
        difficulty === "boss"
          ? "Zero-Slip BOSS Mastery! Ready for a fresh Boss challenge?"
          : `Clean Zero-Slip Solve! Leveling up to ${nextDiff.toUpperCase()}`,
      subtext:
        "You solved every step cleanly without a single slip—your next problem automatically steps up in difficulty.",
    };
  }
  return {
    mode: "targeted_twin",
    nextDifficulty: difficulty,
    headline: "Slip Fixed! Next Up: Targeted Twin Problem",
    subtext:
      "Because we caught a mid-problem slip, your next question mirrors this exact trap with fresh numbers so you lock in a clean zero-slip solve.",
  };
}

export function toClientNotebookDto(
  nb: NotebookProblem & { steps: NotebookStep[] },
): ClientNotebookDto {
  const sortedSteps = [...nb.steps].sort((a, b) => a.step_number - b.step_number);
  return {
    id: nb.id,
    student_id: nb.student_id,
    linked_session_id: nb.linked_session_id,
    recheck_source_session_id: nb.recheck_source_session_id,
    grade_level: nb.grade_level,
    topic: nb.topic,
    difficulty: (nb.difficulty as NotebookDifficulty) || "medium",
    source_type: (nb.source_type as ClientNotebookDto["source_type"]) || "custom",
    language: nb.language === "hi" || nb.language === "mr" ? nb.language : "en",
    problem_prompt: nb.problem_prompt,
    hint: nb.hint,
    target_misconception_slug: nb.target_misconception_slug,
    status: nb.status === "solved" ? "solved" : "in_progress",
    slip_count: nb.slip_count,
    solved_at: nb.solved_at ? nb.solved_at.toISOString() : null,
    updated_at: nb.updated_at.toISOString(),
    steps: sortedSteps.map((s) => ({
      id: s.id,
      step_number: s.step_number,
      raw_input: s.raw_input,
      verdict: s.verdict as "valid_step" | "solved" | "slip",
      feedback: s.feedback,
      misconception_slug: s.misconception_slug,
      misconception_label: s.misconception_label,
      disputed: s.disputed,
      updated_at: s.updated_at.toISOString(),
    })),
  };
}

/**
 * Ultra-fast (<5ms, 0 LLM calls) symbolic check distinguishing:
 * - "solved": simplified final canonical answer reached!
 * - "valid_step": mathematically equivalent intermediate expression (e.g., x^2 + 3x + 3x + 9 or 3/6 + 2/6)!
 * - null: needs live Gemini step verifier (e.g., multi-side equation step or potential slip).
 */
function tryDeterministicStepCheck(params: {
  rawInput: string;
  problemPrompt: string;
  canonicalAnswer: string;
  answerType: PracticeAnswerType;
}): { verdict: "valid_step" | "solved"; feedback: string } | null {
  const cleaned = params.rawInput.trim().replace(/^=\s*/, "").trim();
  if (!cleaned) return null;

  // If the line is an equation with variables on BOTH sides (e.g., "3x - 6 = x + 6" or "2x = 12"),
  // delegate to Gemini unless it's a direct final assignment like "x = 6"
  const eqParts = cleaned.split("=");
  if (eqParts.length === 2) {
    const lhs = eqParts[0]!.trim();
    if (!/^[a-zA-Z]$/.test(lhs)) {
      return null;
    }
  } else if (eqParts.length > 2) {
    return null;
  }

  const grade = gradeMathAnswer(cleaned, params.canonicalAnswer, params.answerType);
  if (!grade.correct) {
    return null;
  }

  const formCheck = checkSimplifiedForm({
    studentInput: cleaned,
    problemPrompt: params.problemPrompt,
    canonicalAnswer: params.canonicalAnswer,
    answerType: params.answerType,
    normalised: grade.normalised,
  });

  if (!formCheck.simplified) {
    return {
      verdict: "valid_step",
      feedback:
        formCheck.feedback ??
        "Right idea, now simplify fully into lowest/combined form on the next line.",
    };
  }

  return {
    verdict: "solved",
    feedback: "Spot on! Final simplified answer verified.",
  };
}

function isPureExpressionLine(rawInput: string): boolean {
  const trimmed = rawInput.trim().replace(/^=\s*/, "").trim();
  return trimmed.length > 0 && !trimmed.includes("=");
}

function extractProblemExpressionCandidate(problemPrompt: string): string | null {
  const stripped = problemPrompt
    .replace(/\$/g, "")
    .replace(/\\text\{[^}]*\}/g, " ")
    .replace(/\\frac\{([^{}]+)\}\{([^{}]+)\}/g, "($1)/($2)")
    .replace(/^(?:expand|simplify|compute|evaluate|calculate|find)[:\s]+/i, "")
    .replace(/\.$/, "")
    .trim();
  if (!stripped || stripped.includes("=")) return null;
  return stripped;
}

export async function createNotebookProblem(params: {
  studentId: string;
  rawPrompt?: string;
  gradeHint?: string;
  topicHint?: string;
  difficultyHint?: NotebookDifficulty;
  sourceType?: "custom" | "chapter";
  language: SupportedLanguage;
  imageBytes?: Uint8Array;
  imageMimeType?: string;
}): Promise<ClientNotebookDto> {
  let verifiedMime: string | undefined;
  if (params.imageBytes && params.imageBytes.byteLength > 0) {
    const check = validateUploadedImageBytes(params.imageBytes, params.imageMimeType);
    if (!check.ok) {
      throw new AppError(check.code, check.message, check.status);
    }
    verifiedMime = check.mimeType;
  } else if (!params.rawPrompt?.trim() && !params.topicHint?.trim()) {
    throw new AppError(
      "MISSING_PROBLEM",
      "Type a math problem, snap a photo, or choose an NCERT chapter to begin.",
      400,
    );
  }

  // Pure chapter/difficulty request (no typed text, no photo): deterministic zero-AI generation!
  const isChapterOnly =
    !params.imageBytes?.byteLength && !params.rawPrompt?.trim() && Boolean(params.topicHint?.trim());

  if (isChapterOnly) {
    const topicHint = params.topicHint!.trim();
    const targetDifficulty: NotebookDifficulty = params.difficultyHint ?? "medium";
    const priorTopicCount = await prisma.notebookProblem.count({
      where: {
        student_id: params.studentId,
        topic: topicHint,
      },
    });
    const ladder = generateParametricSimilarLadder({
      sourceQuestion: `${params.gradeHint ?? "Class 8"} ${topicHint}`,
      gradeLevel: params.gradeHint,
      topic: topicHint,
      language: params.language,
      variationSeed: priorTopicCount + 1,
    });
    const picked =
      ladder.questions.find((q) => q.difficulty === targetDifficulty) ?? ladder.questions[0];

    const created = await prisma.notebookProblem.create({
      data: {
        student_id: params.studentId,
        grade_level: params.gradeHint ?? ladder.grade_level,
        topic: topicHint,
        difficulty: targetDifficulty,
        source_type: "chapter",
        language: params.language,
        problem_prompt: picked.problem_prompt,
        canonical_answer: picked.canonical_answer,
        answer_type: picked.answer_type,
        hint: picked.hint,
        target_misconception_slug: ladder.misconception_slug,
        status: "in_progress",
      },
      include: { steps: true },
    });

    return toClientNotebookDto(created);
  }

  const promptSeed =
    params.rawPrompt?.trim() ||
    `Generate 1 ${params.difficultyHint ?? "medium"} NCERT ${params.gradeHint ?? "Class 8"} problem on ${params.topicHint ?? "Linear Equations"}`;

  const bootstrapped = await bootstrapNotebookProblemWithAi({
    rawPrompt: promptSeed,
    gradeHint: params.gradeHint,
    topicHint: params.topicHint,
    difficultyHint: params.difficultyHint,
    language: params.language,
    imageBytes: params.imageBytes,
    imageMimeType: verifiedMime,
  });

  const created = await prisma.notebookProblem.create({
    data: {
      student_id: params.studentId,
      grade_level: bootstrapped.grade_level,
      topic: bootstrapped.topic,
      difficulty: bootstrapped.difficulty,
      source_type: params.sourceType ?? (params.topicHint && !params.rawPrompt ? "chapter" : "custom"),
      language: params.language,
      problem_prompt: bootstrapped.problem_prompt,
      canonical_answer: bootstrapped.canonical_answer,
      answer_type: bootstrapped.answer_type,
      hint: bootstrapped.hint,
      status: "in_progress",
    },
    include: { steps: true },
  });

  return toClientNotebookDto(created);
}

export async function createNotebookFromRecheck(params: {
  studentId: string;
  sessionId: string;
  language: SupportedLanguage;
}): Promise<ClientNotebookDto> {
  const sourceSession = await prisma.session.findUnique({
    where: { id: params.sessionId },
  });
  if (!sourceSession) {
    throw new AppError("RECHECK_NOT_FOUND", "Recheck session not found.", 404);
  }

  assertSessionOwnership(
    { id: params.studentId, role: "student" },
    sourceSession.student_id,
    "write",
  );

  // Resume existing in-progress recheck notebook if already opened!
  const existingOpen = await prisma.notebookProblem.findFirst({
    where: {
      student_id: params.studentId,
      recheck_source_session_id: sourceSession.id,
      status: "in_progress",
    },
    include: { steps: { orderBy: { step_number: "asc" } } },
  });
  if (existingOpen) {
    return toClientNotebookDto(existingOpen);
  }

  // If session already has a canonical practice problem stored, start in 0ms without an LLM call!
  if (sourceSession.practice_problem && sourceSession.practice_canonical_answer) {
    const fastNotebook = await prisma.notebookProblem.create({
      data: {
        student_id: params.studentId,
        recheck_source_session_id: sourceSession.id,
        grade_level: sourceSession.grade_level,
        topic: sourceSession.topic,
        difficulty: "medium",
        source_type: "recheck",
        language: params.language,
        problem_prompt: sourceSession.practice_problem,
        canonical_answer: sourceSession.practice_canonical_answer,
        answer_type: sourceSession.practice_answer_type ?? "rational",
        hint:
          sourceSession.practice_hint ??
          `3-Day Recheck: Watch out for "${sourceSession.misconception_label}"!`,
        target_misconception_slug: sourceSession.misconception_slug,
        status: "in_progress",
      },
      include: { steps: true },
    });
    return toClientNotebookDto(fastNotebook);
  }

  // Otherwise generate 1 fresh recheck problem targeting that exact misconception via Gemini
  const generated = await generateAdaptiveNextProblemWithAi({
    previousProblem: sourceSession.extracted_problem,
    gradeLevel: sourceSession.grade_level,
    topic: sourceSession.topic,
    nextDifficulty: "medium",
    mode: "targeted_twin",
    targetMisconceptionSlug: sourceSession.misconception_slug,
    language: params.language,
  });

  const created = await prisma.notebookProblem.create({
    data: {
      student_id: params.studentId,
      recheck_source_session_id: sourceSession.id,
      grade_level: generated.grade_level,
      topic: generated.topic,
      difficulty: "medium",
      source_type: "recheck",
      language: params.language,
      problem_prompt: generated.problem_prompt,
      canonical_answer: generated.canonical_answer,
      answer_type: generated.answer_type,
      hint: generated.hint,
      target_misconception_slug: sourceSession.misconception_slug,
      status: "in_progress",
    },
    include: { steps: true },
  });

  return toClientNotebookDto(created);
}

export async function getNotebookForClient(
  notebookId: string,
  actor: Pick<AuthenticatedUser, "id" | "role">,
): Promise<ClientNotebookDto> {
  const nb = await prisma.notebookProblem.findUnique({
    where: { id: notebookId },
    include: { steps: { orderBy: { step_number: "asc" } } },
  });
  if (!nb) {
    throw new AppError("NOTEBOOK_NOT_FOUND", "Notebook problem not found.", 404);
  }
  assertSessionOwnership(actor, nb.student_id, "read");
  return toClientNotebookDto(nb);
}

export async function submitNotebookStep(params: {
  studentId: string;
  notebookId: string;
  stepNumber: number;
  rawInput: string;
  language: SupportedLanguage;
}): Promise<{
  step: ClientNotebookStepDto;
  notebook: ClientNotebookDto;
  adaptationPreview: AdaptationPreview;
}> {
  const nb = await prisma.notebookProblem.findUnique({
    where: { id: params.notebookId },
    include: { steps: { orderBy: { step_number: "asc" } } },
  });
  if (!nb) {
    throw new AppError("NOTEBOOK_NOT_FOUND", "Notebook problem not found.", 404);
  }
  assertSessionOwnership({ id: params.studentId, role: "student" }, nb.student_id, "write");

  const priorValidSteps = nb.steps
    .filter((s) => s.step_number < params.stepNumber && s.verdict === "valid_step")
    .map((s) => s.raw_input);

  // 1. Try <5ms Deterministic Symbolic Check first!
  const fastCheck = tryDeterministicStepCheck({
    rawInput: params.rawInput,
    problemPrompt: nb.problem_prompt,
    canonicalAnswer: nb.canonical_answer,
    answerType: (nb.answer_type as PracticeAnswerType) || "rational",
  });

  let verdict: "valid_step" | "solved" | "slip";
  let feedback: string;
  let misconceptionSlug: string | null = null;
  let misconceptionLabel: string | null = null;
  const aiJudged = !fastCheck;

  if (fastCheck) {
    verdict = fastCheck.verdict;
    feedback = fastCheck.feedback;
  } else {
    const answerType = (nb.answer_type as PracticeAnswerType) || "rational";
    const aiCheck = await verifyNotebookStepWithAi({
      problemPrompt: nb.problem_prompt,
      canonicalAnswer: nb.canonical_answer,
      answerType,
      priorSteps: priorValidSteps,
      currentStep: params.rawInput,
      language: params.language,
    });

    verdict = aiCheck.verdict;
    feedback = aiCheck.socratic_nudge;

    // 3.3a Guard against false "slip" verdicts on expression lines that are value-equivalent
    // to the previous valid step, the problem expression, or the canonical answer
    if (verdict === "slip" && isPureExpressionLine(params.rawInput)) {
      const cleanedLine = params.rawInput.trim().replace(/^=\s*/, "").trim();
      const references: string[] = [];
      const prevValid = priorValidSteps[priorValidSteps.length - 1];
      if (prevValid && isPureExpressionLine(prevValid)) {
        references.push(prevValid.trim().replace(/^=\s*/, "").trim());
      }
      const problemExpr = extractProblemExpressionCandidate(nb.problem_prompt);
      if (problemExpr) {
        references.push(problemExpr);
      }
      references.push(nb.canonical_answer);

      const matchedRef = references.some(
        (ref) => gradeMathAnswer(cleanedLine, ref, answerType).correct,
      );
      if (matchedRef) {
        verdict = "valid_step";
        feedback = "Valid equivalent step! Keep simplifying toward the final answer.";
      }
    }

    if (verdict === "slip") {
      misconceptionSlug = aiCheck.misconception_slug || nb.target_misconception_slug || "step_calculation_slip";
      misconceptionLabel = aiCheck.misconception_label || "Calculation slip";

      // Guardrail: never leak the canonical answer inside a mid-problem slip hint!
      const leakGuard = validateClassmateReply({
        reply: feedback,
        firstWrongStep: params.rawInput,
        extractedProblem: nb.problem_prompt,
        masteryUnlocked: false,
        forbiddenAnswers: [nb.canonical_answer],
      });
      if (!leakGuard.ok) {
        feedback = `Hold on—check that transformation carefully! Hint: ${nb.hint}`;
      }
    }
  }

  const threeDaysFromNow = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000);

  const result = await prisma.$transaction(async (tx) => {
    const savedStep = await tx.notebookStep.upsert({
      where: {
        notebook_id_step_number: {
          notebook_id: nb.id,
          step_number: params.stepNumber,
        },
      },
      update: {
        raw_input: params.rawInput,
        verdict,
        feedback,
        misconception_slug: misconceptionSlug,
        misconception_label: misconceptionLabel,
        ai_judged: aiJudged,
        disputed: false,
      },
      create: {
        notebook_id: nb.id,
        step_number: params.stepNumber,
        raw_input: params.rawInput,
        verdict,
        feedback,
        misconception_slug: misconceptionSlug,
        misconception_label: misconceptionLabel,
        ai_judged: aiJudged,
        disputed: false,
      },
    });

    let linkedSessionId = nb.linked_session_id;

    // Live Bridge to Teacher Misconception Heatmap!
    if (verdict === "slip" && misconceptionSlug && misconceptionLabel) {
      if (!linkedSessionId) {
        const createdSession = await tx.session.create({
          data: {
            student_id: nb.student_id,
            grade_level: nb.grade_level,
            topic: nb.topic,
            image_url: null,
            extracted_problem: nb.problem_prompt.replace(/^\$+|\$+$/g, ""),
            student_steps_json: JSON.stringify([...priorValidSteps, params.rawInput]),
            first_wrong_step: params.rawInput,
            misconception_slug: misconceptionSlug,
            misconception_label: misconceptionLabel,
            friendly_summary: feedback,
            clarity_score: 1,
            status: "teaching",
            used_ai_fallback: false,
          },
        });
        await tx.message.create({
          data: {
            session_id: createdSession.id,
            sender: "ai_classmate",
            content: `Wait, on $${nb.problem_prompt.replace(/^\$+|\$+$/g, "")}$ I also wrote $${params.rawInput}$! ${feedback}`,
          },
        });
        linkedSessionId = createdSession.id;
      }
    }

    const nextSlipCount = verdict === "slip" ? nb.slip_count + 1 : nb.slip_count;

    // If solved: mark linked misconception session completed + resolve playable 3-day recheck!
    if (verdict === "solved") {
      if (linkedSessionId) {
        await tx.session.update({
          where: { id: linkedSessionId },
          data: {
            status: "completed",
            clarity_score: 3,
            recheck_due_at: threeDaysFromNow,
          },
        });
      }

      if (nb.recheck_source_session_id) {
        await tx.session.update({
          where: { id: nb.recheck_source_session_id },
          data:
            nextSlipCount === 0
              ? { recheck_completed_at: new Date() }
              : { recheck_due_at: threeDaysFromNow },
        });
      }
    }

    await tx.notebookProblem.update({
      where: { id: nb.id },
      data: {
        linked_session_id: linkedSessionId,
        slip_count: nextSlipCount,
        ...(misconceptionSlug ? { target_misconception_slug: misconceptionSlug } : {}),
        ...(verdict === "solved"
          ? {
              status: "solved",
              solved_at: new Date(),
            }
          : {}),
      },
    });

    const freshNb = await tx.notebookProblem.findUniqueOrThrow({
      where: { id: nb.id },
      include: { steps: { orderBy: { step_number: "asc" } } },
    });

    return { savedStep, freshNb };
  });

  const dto = toClientNotebookDto(result.freshNb);
  return {
    step: dto.steps.find((s) => s.id === result.savedStep.id) ?? dto.steps[dto.steps.length - 1]!,
    notebook: dto,
    adaptationPreview: buildAdaptationPreview(dto.difficulty, dto.slip_count),
  };
}

export async function disputeNotebookStep(params: {
  studentId: string;
  notebookId: string;
  stepId: string;
}): Promise<{ step: ClientNotebookStepDto; notebook: ClientNotebookDto }> {
  const nb = await prisma.notebookProblem.findUnique({
    where: { id: params.notebookId },
    include: { steps: { orderBy: { step_number: "asc" } } },
  });
  if (!nb) {
    throw new AppError("NOTEBOOK_NOT_FOUND", "Notebook problem not found.", 404);
  }
  assertSessionOwnership({ id: params.studentId, role: "student" }, nb.student_id, "write");

  const targetStep = nb.steps.find((s) => s.id === params.stepId);
  if (!targetStep) {
    throw new AppError("STEP_NOT_FOUND", "Notebook step not found.", 404);
  }

  await prisma.notebookStep.update({
    where: { id: targetStep.id },
    data: { disputed: true },
  });

  const refreshed = await prisma.notebookProblem.findUniqueOrThrow({
    where: { id: nb.id },
    include: { steps: { orderBy: { step_number: "asc" } } },
  });
  const dto = toClientNotebookDto(refreshed);
  const stepDto = dto.steps.find((s) => s.id === targetStep.id)!;
  return { step: stepDto, notebook: dto };
}

export async function adaptNextNotebookProblem(params: {
  studentId: string;
  completedNotebookId: string;
  language: SupportedLanguage;
}): Promise<ClientNotebookDto> {
  const prev = await prisma.notebookProblem.findUnique({
    where: { id: params.completedNotebookId },
    include: { steps: true },
  });
  if (!prev) {
    throw new AppError("NOTEBOOK_NOT_FOUND", "Previous notebook not found.", 404);
  }
  assertSessionOwnership({ id: params.studentId, role: "student" }, prev.student_id, "write");

  const preview = buildAdaptationPreview(
    (prev.difficulty as NotebookDifficulty) || "medium",
    prev.slip_count,
  );

  const lastSlip = [...prev.steps]
    .reverse()
    .find((s) => s.verdict === "slip" && s.misconception_slug);

  const generated = await generateAdaptiveNextProblemWithAi({
    previousProblem: prev.problem_prompt,
    gradeLevel: prev.grade_level,
    topic: prev.topic,
    nextDifficulty: preview.nextDifficulty,
    mode: preview.mode,
    targetMisconceptionSlug: lastSlip?.misconception_slug ?? prev.target_misconception_slug,
    language: params.language,
  });

  const created = await prisma.notebookProblem.create({
    data: {
      student_id: params.studentId,
      grade_level: generated.grade_level,
      topic: generated.topic,
      difficulty: preview.nextDifficulty,
      source_type: "adaptive",
      language: params.language,
      problem_prompt: generated.problem_prompt,
      canonical_answer: generated.canonical_answer,
      answer_type: generated.answer_type,
      hint: generated.hint,
      target_misconception_slug:
        lastSlip?.misconception_slug ?? prev.target_misconception_slug ?? null,
      status: "in_progress",
    },
    include: { steps: true },
  });

  return toClientNotebookDto(created);
}

const CORE_CHAPTERS_BY_GRADE: Record<string, string[]> = {
  "Class 6": ["LCM & HCF", "Fractions", "Integers", "Ratios", "Decimals"],
  "Class 7": ["Fractions", "Decimals", "Percentages", "Linear Equations", "Exponents & Powers"],
  "Class 8": ["Linear Equations", "Exponents & Powers", "Algebraic Identities", "Percentages", "Geometry & Mensuration"],
  "Class 9": ["Algebraic Identities", "Polynomials", "Linear Equations", "Geometry & Mensuration", "Coordinate Geometry"],
  "Class 10": ["Quadratic Equations", "Trigonometry", "Arithmetic Progressions (AP)", "Linear Equations", "Probability"],
};

export async function getStudentDashboardData(studentId: string): Promise<StudentDashboardDto> {
  const [user, notebooks, sessions] = await Promise.all([
    prisma.user.findUniqueOrThrow({
      where: { id: studentId },
      select: { class_name: true },
    }),
    prisma.notebookProblem.findMany({
      where: { student_id: studentId },
      orderBy: { updated_at: "desc" },
      take: 30,
      include: { steps: { orderBy: { step_number: "asc" } } },
    }),
    prisma.session.findMany({
      where: { student_id: studentId },
      orderBy: { created_at: "desc" },
      take: 25,
      select: {
        id: true,
        topic: true,
        grade_level: true,
        misconception_label: true,
        extracted_problem: true,
        status: true,
        recheck_due_at: true,
        recheck_completed_at: true,
      },
    }),
  ]);

  const now = Date.now();
  const activeNotebooks = notebooks
    .filter((n) => n.status === "in_progress")
    .slice(0, 6)
    .map(toClientNotebookDto);

  const solvedNotebooks = notebooks.filter((n) => n.status === "solved");
  const cleanZeroSlipSolves = solvedNotebooks.filter((n) => n.slip_count === 0).length;

  const pendingRechecks = sessions.filter(
    (s) => s.status === "completed" && s.recheck_due_at !== null && s.recheck_completed_at === null,
  );

  const dueRechecks: PlayableRecheckItem[] = [];
  const upcomingRechecks: PlayableRecheckItem[] = [];

  for (const s of pendingRechecks) {
    const dueMs = s.recheck_due_at!.getTime();
    const item: PlayableRecheckItem = {
      sessionId: s.id,
      topic: s.topic,
      gradeLevel: s.grade_level,
      misconceptionLabel: s.misconception_label,
      extractedProblem: s.extracted_problem,
      recheckDueAt: s.recheck_due_at!.toISOString(),
      isDueNow: dueMs <= now,
    };
    if (item.isDueNow) {
      dueRechecks.push(item);
    } else {
      upcomingRechecks.push(item);
    }
  }

  // Build NCERT Chapter Mastery Map
  const studentGrade = CORE_CHAPTERS_BY_GRADE[user.class_name] ? user.class_name : "Class 9";
  const chapterTopics = [
    ...new Set([
      ...(CORE_CHAPTERS_BY_GRADE[studentGrade] ?? CORE_CHAPTERS_BY_GRADE["Class 9"]!),
      ...notebooks.map((n) => n.topic),
      ...sessions.map((s) => s.topic),
    ]),
  ].slice(0, 8);

  const chapterMastery: ChapterMasteryItem[] = chapterTopics.map((topic) => {
    const nbInTopic = solvedNotebooks.filter((n) => n.topic === topic);
    const sessCompleted = sessions.filter((s) => s.topic === topic && s.status === "completed").length;
    const sessOpenSlips = sessions.filter((s) => s.topic === topic && s.status !== "completed").length;

    const solvedCount = nbInTopic.length + sessCompleted;
    const cleanSolveCount =
      nbInTopic.filter((n) => n.slip_count === 0).length +
      sessions.filter((s) => s.topic === topic && s.recheck_completed_at !== null).length;
    const slipCount =
      nbInTopic.reduce((acc, n) => acc + n.slip_count, 0) + sessOpenSlips;

    // Smooth mastery formula: rewards solved volume + clean zero-slip accuracy
    const rawScore = solvedCount * 24 + cleanSolveCount * 14 - sessOpenSlips * 10;
    const masteryPct = Math.max(0, Math.min(100, solvedCount === 0 ? 0 : Math.max(18, rawScore)));

    const recommendedDifficulty: NotebookDifficulty =
      masteryPct >= 80
        ? "boss"
        : masteryPct >= 55
          ? "hard"
          : masteryPct >= 25
            ? "medium"
            : "easy";

    return {
      topic,
      gradeLevel: studentGrade,
      solvedCount,
      cleanSolveCount,
      slipCount,
      masteryPct,
      recommendedDifficulty,
      needsAttention: slipCount > cleanSolveCount || sessOpenSlips > 0,
    };
  });

  return {
    stats: {
      totalSolved: solvedNotebooks.length + sessions.filter((s) => s.status === "completed").length,
      cleanZeroSlipSolves,
      activeCount: activeNotebooks.length,
      dueRechecksCount: dueRechecks.length,
    },
    activeNotebooks,
    dueRechecks,
    upcomingRechecks,
    chapterMastery,
    recentSolved: solvedNotebooks.slice(0, 4).map(toClientNotebookDto),
  };
}
