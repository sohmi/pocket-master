import { z } from "zod";

export const MAX_IMAGE_BYTES = 2 * 1024 * 1024; // 2 MB hard cap (ADR-002)

export const SupportedLanguageSchema = z.enum(["en", "hi", "mr"]).default("en");

export type ValidatedImageResult =
  | { ok: true; mimeType: "image/jpeg" | "image/png" | "image/webp" }
  | { ok: false; status: 400 | 413 | 415; code: string; message: string };

export function validateUploadedImageBytes(
  bytes: Uint8Array,
  declaredMime?: string,
): ValidatedImageResult {
  if (bytes.byteLength === 0) {
    return {
      ok: false,
      status: 400,
      code: "EMPTY_IMAGE",
      message: "Uploaded image file is empty.",
    };
  }
  if (bytes.byteLength > MAX_IMAGE_BYTES) {
    return {
      ok: false,
      status: 413,
      code: "IMAGE_TOO_LARGE",
      message: "Image exceeds the 2 MB upload limit. Please retake a closer photo.",
    };
  }

  // JPEG: FF D8 FF
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return { ok: true, mimeType: "image/jpeg" };
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return { ok: true, mimeType: "image/png" };
  }

  // WebP: "RIFF" .... "WEBP"
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return { ok: true, mimeType: "image/webp" };
  }

  return {
    ok: false,
    status: 415,
    code: "UNSUPPORTED_IMAGE_FORMAT",
    message: `Unsupported image signature (declared: ${declaredMime ?? "unknown"}). Please upload a JPEG, PNG, or WebP photo.`,
  };
}

export const DiagnosisOutputSchema = z.object({
  grade_level: z.string().min(3).max(20),
  topic: z.string().min(2).max(60),
  extracted_problem: z.string().min(1).max(400),
  student_steps: z.array(z.string().min(1).max(300)).min(1).max(12),
  first_wrong_step: z.string().min(1).max(300),
  misconception_slug: z
    .string()
    .min(2)
    .max(64)
    .transform((s) =>
      s
        .toLowerCase()
        .replace(/[^a-z0-9_]+/g, "_")
        .replace(/^_+|_+$/g, "") || "general_slip",
    ),
  misconception_label: z.string().min(2).max(40),
  friendly_summary: z.string().min(4).max(320),
  classmate_opening: z.string().min(4).max(500).optional(),
});

export type DiagnosisOutput = z.infer<typeof DiagnosisOutputSchema>;

export const ClassmateTurnOutputSchema = z.object({
  reply: z.string().min(2).max(900),
  clarity_delta: z.number().int().min(0).max(2).default(1),
  mastery_unlocked: z.boolean(),
  concept_summary: z.string().max(320).optional(),
  next_practice: z
    .object({
      problem_prompt: z.string().min(3).max(400),
      canonical_answer: z.string().min(1).max(96),
      answer_type: z.enum(["rational", "algebraic", "roots", "trig_exact"]).default("rational"),
      hint: z.string().min(3).max(280),
    })
    .optional(),
});

export type ClassmateTurnOutput = z.infer<typeof ClassmateTurnOutputSchema>;

export const PracticeAnswerTypeSchema = z
  .enum(["rational", "algebraic", "roots", "trig_exact"])
  .default("rational");

export type PracticeAnswerType = z.infer<typeof PracticeAnswerTypeSchema>;

export const PracticeGeneratedSchema = z.object({
  problem_prompt: z.string().min(3).max(400),
  canonical_answer: z.string().min(1).max(96),
  answer_type: PracticeAnswerTypeSchema,
  hint: z.string().min(3).max(280),
});

export type PracticeGenerated = z.infer<typeof PracticeGeneratedSchema>;

export const SemanticEquivalenceSchema = z.object({
  equivalent: z.boolean(),
  explanation: z.string().min(1).max(240),
});

export const DiagnoseJsonRequestSchema = z.object({
  studentId: z.string().min(1).max(64).optional(),
  language: SupportedLanguageSchema,
  workText: z.string().trim().min(2, "Please enter a math problem and your attempted step.").max(2000),
});

export const ChatTurnRequestSchema = z.object({
  message: z.string().trim().min(1, "Please type or speak your explanation.").max(1200),
  language: SupportedLanguageSchema,
});

export const ProveRequestSchema = z.object({
  answer: z.string().trim().min(1, "Please enter your answer.").max(120),
  language: SupportedLanguageSchema,
});

export const HeatmapQuerySchema = z.object({
  grade: z.string().default("All Classes"),
  topic: z.string().default("All Topics"),
});

export const ScaffoldStepOutputSchema = z.object({
  step_number: z.number().int().min(1).max(5),
  prompt: z.string().min(2).max(280),
  placeholder: z.string().max(80).default("Enter step answer"),
  expected_answer: z.string().min(1).max(96),
  answer_type: PracticeAnswerTypeSchema,
  hint: z.string().min(2).max(240),
});

export const TrapAnswerOutputSchema = z.object({
  wrong_answer: z.string().min(1).max(96),
  answer_type: PracticeAnswerTypeSchema,
  diagnosis: z.string().min(4).max(360),
  misconception_slug: z.string().min(2).max(64),
});

export const SimilarLadderQuestionOutputSchema = z.object({
  difficulty: z.enum(["easy", "medium", "hard", "boss"]),
  title: z.string().min(2).max(90),
  problem_prompt: z.string().min(4).max(500),
  why_similar: z.string().min(4).max(320),
  hint: z.string().min(4).max(320),
  scaffold_steps: z.array(ScaffoldStepOutputSchema).max(4).default([]),
  trap_answers: z.array(TrapAnswerOutputSchema).max(4).default([]),
  step_by_step_solution: z.string().min(4).max(600),
  canonical_answer: z.string().min(1).max(96),
  answer_type: PracticeAnswerTypeSchema,
});

export const SimilarLadderOutputSchema = z.object({
  grade_level: z.string().min(3).max(20),
  topic: z.string().min(2).max(60),
  misconception_slug: z
    .string()
    .min(2)
    .max(64)
    .transform((s) =>
      s
        .toLowerCase()
        .replace(/[^a-z0-9_]+/g, "_")
        .replace(/^_+|_+$/g, "") || "general_practice",
    ),
  misconception_label: z.string().min(2).max(40),
  questions: z.array(SimilarLadderQuestionOutputSchema).length(4),
});

export const GenerateLadderRequestSchema = z.object({
  sourceQuestion: z.string().trim().min(2, "Enter a math question or topic to practice.").max(1000),
  sourceSessionId: z.string().min(1).max(64).optional(),
  gradeLevel: z.string().max(20).optional(),
  topic: z.string().max(60).optional(),
  misconceptionSlug: z.string().max(64).optional(),
  misconceptionLabel: z.string().max(40).optional(),
  language: SupportedLanguageSchema,
  variationSeed: z.coerce.number().int().min(1).max(10000).optional(),
});

export const LadderAnswerRequestSchema = z.object({
  answer: z.string().trim().min(1, "Enter your answer before checking.").max(120),
  language: SupportedLanguageSchema,
});

export const ScaffoldCheckRequestSchema = z.object({
  stepIndex: z.coerce.number().int().min(0).max(5),
  answer: z.string().trim().min(1, "Enter your step answer.").max(120),
  language: SupportedLanguageSchema,
});
