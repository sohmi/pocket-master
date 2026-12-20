import type { Message, Session, User } from "@prisma/client";
import { AppError } from "@/lib/errors";
import type { SupportedLanguage } from "@/lib/samples";
import {
  diagnoseStudentWork,
  generateClassmateTurn,
  generateFreshPracticeProblem,
  verifySemanticEquivalence,
  type AiExecutionMode,
} from "@/server/ai/gemini-service";
import { prisma } from "@/server/db/client";
import { gradeAnswerWithHybridFallback, type GradeReason } from "@/server/grading/math-grader";
import { checkSimplifiedForm } from "@/server/grading/simplified-form";
import { enforceClassmateGuardrails } from "@/server/guardrails/classmate-guardrails";
import {
  validateUploadedImageBytes,
  type PracticeAnswerType,
} from "@/server/validation/schemas";

export interface ClientMessageDto {
  id: string;
  session_id: string;
  sender: "student" | "ai_classmate";
  content: string;
  created_at: string;
}

export interface ClientSessionDto {
  id: string;
  student_id: string;
  student_code?: string;
  student_name?: string;
  grade_level: string;
  topic: string;
  image_url: null;
  extracted_problem: string;
  student_steps: string[];
  first_wrong_step: string;
  misconception_slug: string;
  misconception_label: string;
  friendly_summary: string;
  clarity_score: number;
  status: "diagnosing" | "teaching" | "proving" | "completed";
  practice_problem: string | null;
  practice_hint: string | null;
  practice_attempts: number;
  used_ai_fallback: boolean;
  recheck_due_at: string | null;
  created_at: string;
  messages: ClientMessageDto[];
}

export function toClientSessionDto(
  session: Session & { messages?: Message[]; student?: User },
): ClientSessionDto {
  let parsedSteps: string[] = [];
  try {
    const raw = JSON.parse(session.student_steps_json) as unknown;
    if (Array.isArray(raw)) {
      parsedSteps = raw.map(String);
    }
  } catch {
    parsedSteps = [session.first_wrong_step];
  }

  // Note: practice_canonical_answer and practice_answer_type are intentionally omitted!
  return {
    id: session.id,
    student_id: session.student_id,
    student_code: session.student?.code,
    student_name: session.student?.name,
    grade_level: session.grade_level,
    topic: session.topic,
    image_url: null,
    extracted_problem: session.extracted_problem,
    student_steps: parsedSteps,
    first_wrong_step: session.first_wrong_step,
    misconception_slug: session.misconception_slug,
    misconception_label: session.misconception_label,
    friendly_summary: session.friendly_summary,
    clarity_score: session.clarity_score,
    status: session.status as ClientSessionDto["status"],
    practice_problem: session.practice_problem,
    practice_hint: session.practice_hint,
    practice_attempts: session.practice_attempts,
    used_ai_fallback: session.used_ai_fallback,
    recheck_due_at: session.recheck_due_at ? session.recheck_due_at.toISOString() : null,
    created_at: session.created_at.toISOString(),
    messages: (session.messages ?? []).map((m) => ({
      id: m.id,
      session_id: m.session_id,
      sender: m.sender as "student" | "ai_classmate",
      content: m.content,
      created_at: m.created_at.toISOString(),
    })),
  };
}

async function resolveDefaultOrRequestedStudent(
  studentId: string | undefined,
  preferredLanguage: SupportedLanguage,
): Promise<User> {
  if (studentId) {
    const existing = await prisma.user.findUnique({ where: { id: studentId } });
    if (existing && existing.role === "student") {
      return existing;
    }
    const byCode = await prisma.user.findUnique({ where: { code: studentId } });
    if (byCode && byCode.role === "student") {
      return byCode;
    }
  }

  const firstStudent = await prisma.user.findFirst({
    where: { role: "student" },
    orderBy: { code: "asc" },
  });
  if (firstStudent) return firstStudent;

  return prisma.user.create({
    data: {
      code: "S1",
      name: "Aarav Kulkarni (Synthetic)",
      role: "student",
      class_name: "Class 7",
      preferred_language: preferredLanguage,
    },
  });
}

export async function createDiagnosisSession(params: {
  studentId?: string;
  language: SupportedLanguage;
  workText?: string;
  imageBytes?: Uint8Array;
  imageMimeType?: string;
}): Promise<{ session: ClientSessionDto; aiMode: AiExecutionMode }> {
  let verifiedMime: string | undefined;

  if (params.imageBytes && params.imageBytes.byteLength > 0) {
    const imgCheck = validateUploadedImageBytes(params.imageBytes, params.imageMimeType);
    if (!imgCheck.ok) {
      throw new AppError(imgCheck.code, imgCheck.message, imgCheck.status);
    }
    verifiedMime = imgCheck.mimeType;
  } else if (!params.workText || params.workText.trim().length < 2) {
    throw new AppError(
      "MISSING_WORK_INPUT",
      "Please snap a photo of your math steps or type your attempted solution.",
      400,
    );
  }

  const student = await resolveDefaultOrRequestedStudent(params.studentId, params.language);

  // Process image strictly in memory; imageBytes goes out of scope after diagnosis!
  const { diagnosis, aiMode } = await diagnoseStudentWork({
    language: params.language,
    typedWork: params.workText,
    imageBytes: params.imageBytes,
    imageMimeType: verifiedMime,
  });

  const openingLine =
    diagnosis.classmate_opening ??
    `Wait, I got $${diagnosis.first_wrong_step}$ for $${diagnosis.extracted_problem}$ too! Can you explain why that step doesn't work?`;

  const created = await prisma.$transaction(async (tx) => {
    const session = await tx.session.create({
      data: {
        student_id: student.id,
        grade_level: diagnosis.grade_level,
        topic: diagnosis.topic,
        image_url: null, // Strictly NULL per ADR-002 / ADR-014
        extracted_problem: diagnosis.extracted_problem,
        student_steps_json: JSON.stringify(diagnosis.student_steps),
        first_wrong_step: diagnosis.first_wrong_step,
        misconception_slug: diagnosis.misconception_slug,
        misconception_label: diagnosis.misconception_label,
        friendly_summary: diagnosis.friendly_summary,
        clarity_score: 0,
        status: "teaching",
        used_ai_fallback: false,
      },
    });

    await tx.message.create({
      data: {
        session_id: session.id,
        sender: "ai_classmate",
        content: openingLine,
      },
    });

    return tx.session.findUniqueOrThrow({
      where: { id: session.id },
      include: {
        student: true,
        messages: { orderBy: { created_at: "asc" } },
      },
    });
  });

  return {
    session: toClientSessionDto(created),
    aiMode,
  };
}

export async function handleClassmateTurn(params: {
  sessionId: string;
  studentMessage: string;
  language: SupportedLanguage;
}): Promise<{
  session: ClientSessionDto;
  masteryUnlocked: boolean;
  aiMode: AiExecutionMode;
  usedGuardrailFallback: boolean;
}> {
  const existing = await prisma.session.findUnique({
    where: { id: params.sessionId },
    include: {
      student: true,
      messages: { orderBy: { created_at: "asc" } },
    },
  });

  if (!existing) {
    throw new AppError("SESSION_NOT_FOUND", "Learning session not found.", 404);
  }
  if (existing.status === "completed") {
    throw new AppError("SESSION_COMPLETED", "This session is already completed!", 400);
  }

  const historyForPrompt: Array<{ sender: "student" | "ai_classmate"; content: string }> = [
    ...existing.messages.map((m) => ({
      sender: m.sender as "student" | "ai_classmate",
      content: m.content,
    })),
    { sender: "student", content: params.studentMessage },
  ];

  const initialGen = await generateClassmateTurn({
    language: params.language,
    gradeLevel: existing.grade_level,
    topic: existing.topic,
    extractedProblem: existing.extracted_problem,
    firstWrongStep: existing.first_wrong_step,
    misconceptionSlug: existing.misconception_slug,
    clarityScore: existing.clarity_score,
    history: historyForPrompt,
  });

  let finalAiMode: AiExecutionMode = initialGen.aiMode;

  const guarded = await enforceClassmateGuardrails({
    initial: initialGen.turn,
    firstWrongStep: existing.first_wrong_step,
    extractedProblem: existing.extracted_problem,
    topic: existing.topic,
    language: params.language,
    regenerateOnce: async (failureReason) => {
      const retry = await generateClassmateTurn({
        language: params.language,
        gradeLevel: existing.grade_level,
        topic: existing.topic,
        extractedProblem: existing.extracted_problem,
        firstWrongStep: existing.first_wrong_step,
        misconceptionSlug: existing.misconception_slug,
        clarityScore: existing.clarity_score,
        history: historyForPrompt,
        strictConstraintNote:
          failureReason === "answer_leak"
            ? "Do NOT reveal the final answer or state the textbook formula directly; ask the student a question instead."
            : "Do NOT write any false numeric equality except referencing the original wrong step.",
      });
      finalAiMode = retry.aiMode;
      return retry.turn;
    },
  });

  const nextClarity = Math.min(
    3,
    existing.clarity_score + Math.max(0, guarded.clarity_delta),
  );
  const masteryUnlocked = guarded.mastery_unlocked || nextClarity >= 3;

  let practiceData: {
    problem_prompt: string;
    canonical_answer: string;
    answer_type: PracticeAnswerType;
    hint: string;
  } | null = null;

  if (masteryUnlocked && !existing.practice_problem) {
    // Fast-path optimization: use practice problem returned inline in the single classmate call!
    if (guarded.next_practice) {
      practiceData = guarded.next_practice;
    } else {
      const genPractice = await generateFreshPracticeProblem({
        language: params.language,
        gradeLevel: existing.grade_level,
        topic: existing.topic,
        extractedProblem: existing.extracted_problem,
        misconceptionSlug: existing.misconception_slug,
      });
      practiceData = genPractice.practice;
    }
  }

  const nowTs = Date.now();
  const updated = await prisma.$transaction(async (tx) => {
    await tx.message.createMany({
      data: [
        {
          session_id: existing.id,
          sender: "student",
          content: params.studentMessage,
          created_at: new Date(nowTs),
        },
        {
          session_id: existing.id,
          sender: "ai_classmate",
          content: guarded.reply,
          created_at: new Date(nowTs + 10),
        },
      ],
    });

    await tx.session.update({
      where: { id: existing.id },
      data: {
        clarity_score: masteryUnlocked ? 3 : nextClarity,
        status: masteryUnlocked ? "proving" : "teaching",
        used_ai_fallback: false,
        ...(practiceData
          ? {
              practice_problem: practiceData.problem_prompt,
              practice_canonical_answer: practiceData.canonical_answer,
              practice_answer_type: practiceData.answer_type,
              practice_hint: practiceData.hint,
            }
          : {}),
      },
    });

    return tx.session.findUniqueOrThrow({
      where: { id: existing.id },
      include: {
        student: true,
        messages: { orderBy: { created_at: "asc" } },
      },
    });
  });

  return {
    session: toClientSessionDto(updated),
    masteryUnlocked: updated.status === "proving",
    aiMode: finalAiMode,
    usedGuardrailFallback: guarded.usedGuardrailFallback,
  };
}

export async function submitPracticeProof(params: {
  sessionId: string;
  studentAnswer: string;
  language: SupportedLanguage;
}): Promise<{
  correct: boolean;
  reason: GradeReason;
  tier: "deterministic" | "gemini_fallback";
  feedback: string;
  session: ClientSessionDto;
}> {
  const existing = await prisma.session.findUnique({
    where: { id: params.sessionId },
    include: {
      student: true,
      messages: { orderBy: { created_at: "asc" } },
    },
  });

  if (!existing) {
    throw new AppError("SESSION_NOT_FOUND", "Learning session not found.", 404);
  }
  if (!existing.practice_problem || !existing.practice_canonical_answer) {
    throw new AppError(
      "PRACTICE_NOT_READY",
      "Teach your AI classmate first to unlock the practice verification problem!",
      400,
    );
  }

  const answerType = (existing.practice_answer_type as PracticeAnswerType) || "rational";
  let gradeResult = await gradeAnswerWithHybridFallback({
    problem: existing.practice_problem,
    studentAnswer: params.studentAnswer,
    canonicalAnswer: existing.practice_canonical_answer,
    answerType,
    language: params.language,
    semanticChecker: verifySemanticEquivalence,
  });

  if (gradeResult.correct) {
    const formCheck = checkSimplifiedForm({
      studentInput: params.studentAnswer,
      problemPrompt: existing.practice_problem,
      canonicalAnswer: existing.practice_canonical_answer,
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

  const threeDaysMs = 3 * 24 * 60 * 60 * 1000;
  const recheckDue = gradeResult.correct ? new Date(Date.now() + threeDaysMs) : null;

  const updated = await prisma.session.update({
    where: { id: existing.id },
    data: {
      practice_attempts: { increment: 1 },
      ...(gradeResult.correct
        ? {
            status: "completed",
            recheck_due_at: recheckDue,
          }
        : {}),
    },
    include: {
      student: true,
      messages: { orderBy: { created_at: "asc" } },
    },
  });

  let feedback: string;
  if (gradeResult.correct) {
    feedback =
      params.language === "hi"
        ? "शानदार! आपका उत्तर बिल्कुल सही है—मास्टरी बैज अनलॉक और 3 दिन बाद का रीचेक सेट!"
        : params.language === "mr"
          ? "जबरदस्त! तुमचे उत्तर अगदी बरोबर आहे—प्राविण्य पदक अनलॉक आणि 3 दिवसांनंतरची उजळणी सज्ज!"
          : "Spot on! Mastery verified—badge unlocked and your 3-day spaced recheck is scheduled!";
  } else if (gradeResult.reason === "UNFINISHED_FORM") {
    feedback = gradeResult.feedback ?? "Right idea, now simplify fully!";
  } else if (gradeResult.reason === "ROUNDED_DECIMAL") {
    feedback = "So close! Write the exact fraction instead of rounding the decimal.";
  } else if (gradeResult.reason === "DIVISION_BY_ZERO") {
    feedback = "Watch out—denominator cannot be zero!";
  } else {
    feedback =
      existing.practice_hint
        ? `Not quite yet—hint: ${existing.practice_hint}`
        : "Not quite yet! Double-check the exact step you just taught your classmate and try again.";
  }

  return {
    correct: gradeResult.correct,
    reason: gradeResult.reason,
    tier: gradeResult.tier,
    feedback,
    session: toClientSessionDto(updated),
  };
}

export async function getSessionForClient(sessionId: string): Promise<ClientSessionDto> {
  const session = await prisma.session.findUnique({
    where: { id: sessionId },
    include: {
      student: true,
      messages: { orderBy: { created_at: "asc" } },
    },
  });
  if (!session) {
    throw new AppError("SESSION_NOT_FOUND", "Session not found.", 404);
  }
  return toClientSessionDto(session);
}

export async function listStudentHomeData(studentId?: string): Promise<{
  activeStudent: {
    id: string;
    code: string;
    name: string;
    class_name: string;
    preferred_language: string;
  };
  students: Array<{
    id: string;
    code: string;
    name: string;
    class_name: string;
    preferred_language: string;
  }>;
  upcomingRechecks: Array<{
    sessionId: string;
    topic: string;
    gradeLevel: string;
    misconceptionLabel: string;
    extractedProblem: string;
    recheckDueAt: string;
  }>;
  recentSessions: ClientSessionDto[];
}> {
  const students = await prisma.user.findMany({
    where: { role: "student" },
    orderBy: { code: "asc" },
  });

  const active =
    students.find((s) => s.id === studentId || s.code === studentId) ??
    students.find((s) => s.code === "S7") ??
    students[0] ??
    (await resolveDefaultOrRequestedStudent(undefined, "en"));

  const sessions = await prisma.session.findMany({
    where: { student_id: active.id },
    orderBy: { created_at: "desc" },
    take: 10,
    include: {
      student: true,
      messages: { orderBy: { created_at: "asc" } },
    },
  });

  const upcomingRechecks = sessions
    .filter((s) => s.status === "completed" && s.recheck_due_at !== null)
    .map((s) => ({
      sessionId: s.id,
      topic: s.topic,
      gradeLevel: s.grade_level,
      misconceptionLabel: s.misconception_label,
      extractedProblem: s.extracted_problem,
      recheckDueAt: s.recheck_due_at!.toISOString(),
    }));

  return {
    activeStudent: {
      id: active.id,
      code: active.code,
      name: active.name,
      class_name: active.class_name,
      preferred_language: active.preferred_language,
    },
    students: students.map((s) => ({
      id: s.id,
      code: s.code,
      name: s.name,
      class_name: s.class_name,
      preferred_language: s.preferred_language,
    })),
    upcomingRechecks,
    recentSessions: sessions.slice(0, 5).map(toClientSessionDto),
  };
}
