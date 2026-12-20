import type { PracticeQuestion, PracticeSet } from "@prisma/client";
import { AppError } from "@/lib/errors";
import type { SupportedLanguage } from "@/lib/samples";
import {
  generateSimilarLadderWithAi,
  verifySemanticEquivalence,
} from "@/server/ai/gemini-service";
import type { ScaffoldStep, TrapAnswer } from "@/server/ai/parametric-generator";
import { analyzeQuestionDna, type QuestionDna } from "@/server/ai/question-analyzer";
import { assertSessionOwnership } from "@/server/auth/auth-service";
import { prisma } from "@/server/db/client";
import {
  gradeAnswerWithHybridFallback,
  gradeMathAnswer,
  type GradeReason,
} from "@/server/grading/math-grader";
import { checkSimplifiedForm } from "@/server/grading/simplified-form";
import {
  validateUploadedImageBytes,
  type PracticeAnswerType,
} from "@/server/validation/schemas";

export interface ClientScaffoldStepDto {
  step_number: number;
  prompt: string;
  placeholder: string;
  hint: string;
  // expected_answer is strictly omitted!
}

export interface ClientPracticeQuestionDto {
  id: string;
  set_id: string;
  level_order: 1 | 2 | 3 | 4;
  difficulty: "easy" | "medium" | "hard" | "boss";
  stars: 1 | 2 | 3 | 4;
  title: string;
  problem_prompt: string;
  why_similar: string;
  hint: string;
  scaffold_steps: ClientScaffoldStepDto[];
  step_by_step_solution: string | null; // Hidden while status === "pending"
  status: "pending" | "solved" | "revealed";
  attempts: number;
  last_student_answer: string | null;
  solved_at: string | null;
  canRevealSolution: boolean;
}

export interface ClientPracticeSetDto {
  id: string;
  student_id: string;
  source_session_id: string | null;
  source_question: string;
  grade_level: string;
  topic: string;
  misconception_slug: string;
  misconception_label: string;
  dna: QuestionDna;
  language: SupportedLanguage;
  variation_seed: number;
  ai_mode: "gemini";
  earnedStars: number;
  maxStars: number;
  completedCount: number;
  created_at: string;
  questions: ClientPracticeQuestionDto[];
}

export interface TrapCaughtInfo {
  matched: true;
  diagnosis: string;
  misconceptionSlug: string;
}

export type AdaptiveRecommendation =
  | "level_up"
  | "unlock_boss_hots"
  | "step_down_warmup"
  | "ladder_mastered"
  | null;

function starsForDifficulty(diff: string): 1 | 2 | 3 | 4 {
  if (diff === "boss") return 4;
  if (diff === "hard") return 3;
  if (diff === "medium") return 2;
  return 1;
}

function parseScaffoldStepsSafe(json: string): ScaffoldStep[] {
  try {
    const parsed = JSON.parse(json) as unknown;
    return Array.isArray(parsed) ? (parsed as ScaffoldStep[]) : [];
  } catch {
    return [];
  }
}

function parseTrapAnswersSafe(json: string): TrapAnswer[] {
  try {
    const parsed = JSON.parse(json) as unknown;
    return Array.isArray(parsed) ? (parsed as TrapAnswer[]) : [];
  } catch {
    return [];
  }
}

export function toClientPracticeQuestionDto(q: PracticeQuestion): ClientPracticeQuestionDto {
  const isUnlockedSolution = q.status === "solved" || q.status === "revealed";
  const rawSteps = parseScaffoldStepsSafe(q.scaffold_steps_json);

  // Notice: canonical_answer, trap_answers, and scaffold expected_answer are NEVER sent to client!
  return {
    id: q.id,
    set_id: q.set_id,
    level_order: q.level_order as 1 | 2 | 3 | 4,
    difficulty: q.difficulty as "easy" | "medium" | "hard" | "boss",
    stars: starsForDifficulty(q.difficulty),
    title: q.title,
    problem_prompt: q.problem_prompt,
    why_similar: q.why_similar,
    hint: q.hint,
    scaffold_steps: rawSteps.map((s) => ({
      step_number: s.step_number,
      prompt: s.prompt,
      placeholder: s.placeholder,
      hint: s.hint,
    })),
    step_by_step_solution: isUnlockedSolution ? q.step_by_step_solution : null,
    status: q.status as "pending" | "solved" | "revealed",
    attempts: q.attempts,
    last_student_answer: q.last_student_answer,
    solved_at: q.solved_at ? q.solved_at.toISOString() : null,
    canRevealSolution: q.status === "pending" && q.attempts >= 2,
  };
}

export function toClientPracticeSetDto(
  set: PracticeSet & { questions: PracticeQuestion[] },
): ClientPracticeSetDto {
  const sorted = [...set.questions].sort((a, b) => a.level_order - b.level_order);
  const questions = sorted.map(toClientPracticeQuestionDto);

  let earnedStars = 0;
  let maxStars = 0;
  let completedCount = 0;
  for (const q of questions) {
    maxStars += q.stars;
    if (q.status === "solved") {
      earnedStars += q.stars;
      completedCount += 1;
    }
  }

  let parsedDna: QuestionDna;
  try {
    const raw = JSON.parse(set.dna_json) as Partial<QuestionDna>;
    parsedDna =
      raw && raw.family && raw.subtype
        ? (raw as QuestionDna)
        : analyzeQuestionDna(set.source_question, {
            topic: set.topic,
            misconceptionSlug: set.misconception_slug,
            gradeLevel: set.grade_level,
          });
  } catch {
    parsedDna = analyzeQuestionDna(set.source_question, {
      topic: set.topic,
      misconceptionSlug: set.misconception_slug,
      gradeLevel: set.grade_level,
    });
  }

  return {
    id: set.id,
    student_id: set.student_id,
    source_session_id: set.source_session_id,
    source_question: set.source_question,
    grade_level: set.grade_level,
    topic: set.topic,
    misconception_slug: set.misconception_slug,
    misconception_label: set.misconception_label,
    dna: parsedDna,
    language: set.language === "hi" || set.language === "mr" ? set.language : "en",
    variation_seed: set.variation_seed,
    ai_mode: "gemini",
    earnedStars,
    maxStars: maxStars || 10,
    completedCount,
    created_at: set.created_at.toISOString(),
    questions,
  };
}

export async function generateSimilarPracticeLadder(params: {
  studentId: string;
  sourceQuestion: string;
  sourceSessionId?: string;
  gradeLevel?: string;
  topic?: string;
  misconceptionSlug?: string;
  misconceptionLabel?: string;
  language: SupportedLanguage;
  variationSeed?: number;
  imageBytes?: Uint8Array;
  imageMimeType?: string;
}): Promise<{ practiceSet: ClientPracticeSetDto; aiMode: "gemini" }> {
  let verifiedMime: string | undefined;
  if (params.imageBytes && params.imageBytes.byteLength > 0) {
    const check = validateUploadedImageBytes(params.imageBytes, params.imageMimeType);
    if (!check.ok) {
      throw new AppError(check.code, check.message, check.status);
    }
    verifiedMime = check.mimeType;
  }

  let effectiveGrade = params.gradeLevel;
  let effectiveTopic = params.topic;
  let effectiveSlug = params.misconceptionSlug;
  let effectiveLabel = params.misconceptionLabel;

  if (params.sourceSessionId) {
    const linked = await prisma.session.findUnique({
      where: { id: params.sourceSessionId },
    });
    if (linked) {
      assertSessionOwnership({ id: params.studentId, role: "student" }, linked.student_id, "write");
      effectiveGrade = effectiveGrade ?? linked.grade_level;
      effectiveTopic = effectiveTopic ?? linked.topic;
      effectiveSlug = effectiveSlug ?? linked.misconception_slug;
      effectiveLabel = effectiveLabel ?? linked.misconception_label;
    }
  }

  const effectiveSourceText =
    params.sourceQuestion.trim() ||
    (verifiedMime ? "Photographed Class 6–10 Math Question" : "");

  if (effectiveSourceText.length < 2) {
    throw new AppError("MISSING_QUESTION", "Enter a math question or snap a textbook photo.", 400);
  }

  const existingCount = await prisma.practiceSet.count({
    where: {
      student_id: params.studentId,
      source_question: effectiveSourceText,
    },
  });
  const variationSeed = params.variationSeed ?? existingCount + 1;

  const { ladder, aiMode } = await generateSimilarLadderWithAi({
    sourceQuestion: effectiveSourceText,
    gradeLevel: effectiveGrade,
    topic: effectiveTopic,
    misconceptionSlug: effectiveSlug,
    misconceptionLabel: effectiveLabel,
    language: params.language,
    variationSeed,
    imageBytes: params.imageBytes,
    imageMimeType: verifiedMime,
  });

  const created = await prisma.$transaction(async (tx) => {
    const set = await tx.practiceSet.create({
      data: {
        student_id: params.studentId,
        source_session_id: params.sourceSessionId ?? null,
        source_question: effectiveSourceText,
        grade_level: ladder.grade_level,
        topic: ladder.topic,
        misconception_slug: ladder.misconception_slug,
        misconception_label: ladder.misconception_label,
        dna_json: JSON.stringify(ladder.dna),
        language: params.language,
        variation_seed: variationSeed,
        ai_mode: aiMode,
      },
    });

    await tx.practiceQuestion.createMany({
      data: ladder.questions.map((q) => ({
        set_id: set.id,
        level_order: q.level_order,
        difficulty: q.difficulty,
        title: q.title,
        problem_prompt: q.problem_prompt,
        why_similar: q.why_similar,
        hint: q.hint,
        scaffold_steps_json: JSON.stringify(q.scaffold_steps ?? []),
        trap_answers_json: JSON.stringify(q.trap_answers ?? []),
        step_by_step_solution: q.step_by_step_solution,
        canonical_answer: q.canonical_answer,
        answer_type: q.answer_type,
        status: "pending",
      })),
    });

    return tx.practiceSet.findUniqueOrThrow({
      where: { id: set.id },
      include: { questions: { orderBy: { level_order: "asc" } } },
    });
  });

  return {
    practiceSet: toClientPracticeSetDto(created),
    aiMode,
  };
}

export async function checkScaffoldStepAnswer(params: {
  studentId: string;
  questionId: string;
  stepIndex: number;
  studentAnswer: string;
  language: SupportedLanguage;
}): Promise<{ correct: boolean; feedback: string }> {
  const question = await prisma.practiceQuestion.findUnique({
    where: { id: params.questionId },
    include: { practice_set: true },
  });

  if (!question) {
    throw new AppError("QUESTION_NOT_FOUND", "Practice question not found.", 404);
  }

  assertSessionOwnership(
    { id: params.studentId, role: "student" },
    question.practice_set.student_id,
    "write",
  );

  const steps = parseScaffoldStepsSafe(question.scaffold_steps_json);
  const step = steps[params.stepIndex];
  if (!step) {
    throw new AppError("STEP_NOT_FOUND", "Guided step not found.", 404);
  }

  const grade = await gradeAnswerWithHybridFallback({
    problem: step.prompt,
    studentAnswer: params.studentAnswer,
    canonicalAnswer: step.expected_answer,
    answerType: step.answer_type,
    language: params.language,
    semanticChecker: verifySemanticEquivalence,
  });

  return {
    correct: grade.correct,
    feedback: grade.correct
      ? `Step ${step.step_number} locked in! Ready for the next step.`
      : `Almost! Hint: ${step.hint}`,
  };
}

export async function submitPracticeLadderAnswer(params: {
  studentId: string;
  questionId: string;
  studentAnswer: string;
  language: SupportedLanguage;
}): Promise<{
  correct: boolean;
  reason: GradeReason;
  tier: "deterministic" | "gemini_fallback";
  feedback: string;
  trapCaught: TrapCaughtInfo | null;
  adaptiveRecommendation: AdaptiveRecommendation;
  question: ClientPracticeQuestionDto;
  practiceSet: ClientPracticeSetDto;
}> {
  const question = await prisma.practiceQuestion.findUnique({
    where: { id: params.questionId },
    include: { practice_set: true },
  });

  if (!question) {
    throw new AppError("QUESTION_NOT_FOUND", "Practice question not found.", 404);
  }

  assertSessionOwnership(
    { id: params.studentId, role: "student" },
    question.practice_set.student_id,
    "write",
  );

  const answerType = (question.answer_type as PracticeAnswerType) || "rational";
  let gradeResult = await gradeAnswerWithHybridFallback({
    problem: question.problem_prompt,
    studentAnswer: params.studentAnswer,
    canonicalAnswer: question.canonical_answer,
    answerType,
    language: params.language,
    semanticChecker: verifySemanticEquivalence,
  });

  if (gradeResult.correct) {
    const formCheck = checkSimplifiedForm({
      studentInput: params.studentAnswer,
      problemPrompt: question.problem_prompt,
      canonicalAnswer: question.canonical_answer,
      answerType,
      normalised: gradeResult.normalised,
    });
    if (!formCheck.simplified) {
      gradeResult = {
        ...gradeResult,
        correct: false,
        reason: "UNFINISHED_FORM",
        feedback: formCheck.feedback ?? "Right idea, now simplify fully!",
      };
    }
  }

  // Trap-Catcher Engine: Check whether wrong answer matches a known misconception trap!
  let trapCaught: TrapCaughtInfo | null = null;
  if (!gradeResult.correct) {
    const traps = parseTrapAnswersSafe(question.trap_answers_json);
    for (const trap of traps) {
      const match = gradeMathAnswer(params.studentAnswer, trap.wrong_answer, trap.answer_type);
      if (match.correct) {
        trapCaught = {
          matched: true,
          diagnosis: trap.diagnosis,
          misconceptionSlug: trap.misconception_slug,
        };
        break;
      }
    }
  }

  const nextAttempts = question.attempts + 1;

  const updatedQuestion = await prisma.practiceQuestion.update({
    where: { id: question.id },
    data: {
      attempts: { increment: 1 },
      last_student_answer: params.studentAnswer,
      ...(gradeResult.correct
        ? {
            status: "solved",
            solved_at: new Date(),
          }
        : {}),
    },
  });

  const fullSet = await prisma.practiceSet.findUniqueOrThrow({
    where: { id: question.set_id },
    include: { questions: { orderBy: { level_order: "asc" } } },
  });

  // Adaptive Step-Up / Step-Down Recommendation
  let adaptiveRecommendation: AdaptiveRecommendation = null;
  if (gradeResult.correct) {
    if (question.difficulty === "boss") {
      adaptiveRecommendation = "ladder_mastered";
    } else if (question.difficulty === "hard") {
      adaptiveRecommendation = "unlock_boss_hots";
    } else {
      adaptiveRecommendation = "level_up";
    }
  } else if (
    nextAttempts >= 2 &&
    (question.difficulty === "medium" ||
      question.difficulty === "hard" ||
      question.difficulty === "boss")
  ) {
    adaptiveRecommendation = "step_down_warmup";
  }

  let feedback: string;
  if (gradeResult.correct) {
    if (question.difficulty === "boss") {
      feedback = "BOSS HOTS Conquered! +4★ — you truly own this concept!";
    } else if (question.difficulty === "hard") {
      feedback = "HARD Exam Challenge Crushed! +3★ — Bonus BOSS HOTS (★★★★) unlocked!";
    } else if (question.difficulty === "medium") {
      feedback = "MEDIUM Solved! +2★ — ready for the HARD board challenge!";
    } else {
      feedback = "EASY Warmup Solved! +1★ — level up to MEDIUM!";
    }
  } else if (gradeResult.reason === "UNFINISHED_FORM") {
    feedback = gradeResult.feedback ?? "Right idea, now simplify fully!";
  } else if (trapCaught) {
    feedback = trapCaught.diagnosis;
  } else if (gradeResult.reason === "ROUNDED_DECIMAL") {
    feedback = "Almost! Write the exact fraction instead of a rounded decimal.";
  } else if (gradeResult.reason === "DIVISION_BY_ZERO") {
    feedback = "Denominator cannot be zero—check your fraction!";
  } else {
    feedback = `Not quite yet—hint: ${question.hint}`;
  }

  return {
    correct: gradeResult.correct,
    reason: gradeResult.reason,
    tier: gradeResult.tier,
    feedback,
    trapCaught,
    adaptiveRecommendation,
    question: toClientPracticeQuestionDto(updatedQuestion),
    practiceSet: toClientPracticeSetDto(fullSet),
  };
}

export async function revealPracticeSolution(params: {
  studentId: string;
  questionId: string;
}): Promise<{
  question: ClientPracticeQuestionDto;
  practiceSet: ClientPracticeSetDto;
}> {
  const question = await prisma.practiceQuestion.findUnique({
    where: { id: params.questionId },
    include: { practice_set: true },
  });

  if (!question) {
    throw new AppError("QUESTION_NOT_FOUND", "Practice question not found.", 404);
  }

  assertSessionOwnership(
    { id: params.studentId, role: "student" },
    question.practice_set.student_id,
    "write",
  );

  if (question.status === "pending" && question.attempts < 2) {
    throw new AppError(
      "ATTEMPTS_REQUIRED",
      "Give it at least 2 tries with the hint before revealing the worked solution!",
      400,
    );
  }

  const updated =
    question.status === "pending"
      ? await prisma.practiceQuestion.update({
          where: { id: question.id },
          data: { status: "revealed" },
        })
      : question;

  const fullSet = await prisma.practiceSet.findUniqueOrThrow({
    where: { id: question.set_id },
    include: { questions: { orderBy: { level_order: "asc" } } },
  });

  return {
    question: toClientPracticeQuestionDto(updated),
    practiceSet: toClientPracticeSetDto(fullSet),
  };
}

export async function listStudentPracticeSets(
  studentId: string,
): Promise<ClientPracticeSetDto[]> {
  const sets = await prisma.practiceSet.findMany({
    where: { student_id: studentId },
    orderBy: { created_at: "desc" },
    take: 8,
    include: { questions: { orderBy: { level_order: "asc" } } },
  });
  return sets.map(toClientPracticeSetDto);
}
