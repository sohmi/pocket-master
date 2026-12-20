import { GoogleGenAI, Type, type Schema } from "@google/genai";
import { getEnv, getModelChain } from "@/lib/env";
import { AppError } from "@/lib/errors";
import { logEvent } from "@/lib/logger";
import type { SupportedLanguage } from "@/lib/samples";
import {
  isRateLimitError,
  runWithGeminiConcurrency,
  runWithRateLimitBackoff,
} from "@/server/ai/ai-runtime";
import { generateAndVerifyProblem } from "@/server/ai/answer-key-verifier";
import type { GeneratedLadderOutput } from "@/server/ai/parametric-generator";
import { analyzeQuestionDna } from "@/server/ai/question-analyzer";
import { gradeMathAnswer } from "@/server/grading/math-grader";
import {
  buildClassmatePrompt,
  buildDiagnosisPrompt,
  buildPracticePrompt,
  buildSemanticEquivalencePrompt,
  buildSimilarLadderPrompt,
} from "@/server/prompts/templates";
import {
  ClassmateTurnOutputSchema,
  DiagnosisOutputSchema,
  PracticeGeneratedSchema,
  SemanticEquivalenceSchema,
  SimilarLadderOutputSchema,
  type ClassmateTurnOutput,
  type DiagnosisOutput,
  type PracticeAnswerType,
  type PracticeGenerated,
} from "@/server/validation/schemas";

export type AiExecutionMode = "gemini";

// Singleton SDK client cache keyed by API key (avoids recreating SDK client on every request)
let cachedClientKey = "";
let cachedClient: GoogleGenAI | null = null;

function getGeminiClient(): GoogleGenAI {
  const apiKey = getEnv().GEMINI_API_KEY.trim();
  if (!apiKey) {
    throw new AppError(
      "GEMINI_API_KEY_MISSING",
      "GEMINI_API_KEY is not configured. Paste your Google Gemini API key into .env and restart the server.",
      503,
    );
  }
  if (!cachedClient || cachedClientKey !== apiKey) {
    cachedClient = new GoogleGenAI({ apiKey });
    cachedClientKey = apiKey;
  }
  return cachedClient;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isAuthError(msg: string): boolean {
  return /API_KEY_INVALID|API key not valid|401|403|PERMISSION_DENIED/i.test(msg);
}

function isModelNotFoundError(msg: string): boolean {
  return /404|NOT_FOUND|no longer available/i.test(msg);
}

async function callGeminiStructured<T>(params: {
  task: "diagnosis" | "chat" | "grading";
  promptVersion: string;
  prompt: string;
  responseSchema: Schema;
  parseOutput: (raw: unknown) => T;
  inlineImage?: { bytes: Uint8Array; mimeType: string };
}): Promise<{ data: T; modelUsed: string }> {
  const env = getEnv();
  const ai = getGeminiClient();
  const chain = getModelChain(params.task);

  let sawRateLimit = false;
  let lastErrorMsg = "";

  for (let idx = 0; idx < chain.length; idx++) {
    const model = chain[idx]!;
    try {
      const contents = params.inlineImage
        ? [
            {
              role: "user" as const,
              parts: [
                {
                  inlineData: {
                    mimeType: params.inlineImage.mimeType,
                    data: Buffer.from(params.inlineImage.bytes).toString("base64"),
                  },
                },
                { text: params.prompt },
              ],
            },
          ]
        : params.prompt;

      const response = await runWithRateLimitBackoff(
        () =>
          runWithGeminiConcurrency(async () => {
            const timeoutPromise = new Promise<never>((_, reject) =>
              setTimeout(() => reject(new Error("GEMINI_TIMEOUT")), env.GEMINI_TIMEOUT_MS),
            );
            return Promise.race([
              ai.models.generateContent({
                model,
                contents,
                config: {
                  responseMimeType: "application/json",
                  responseSchema: params.responseSchema,
                  temperature: params.task === "grading" ? 0.0 : 0.25,
                },
              }),
              timeoutPromise,
            ]);
          }),
        { maxRetries: 2 },
      );

      const text = response.text;
      if (!text) {
        throw new Error("EMPTY_MODEL_RESPONSE");
      }
      const parsedJson: unknown = JSON.parse(text);
      const validated = params.parseOutput(parsedJson);

      logEvent("info", "gemini_call_ok", {
        task: params.task,
        promptVersion: params.promptVersion,
        model,
      });

      return { data: validated, modelUsed: model };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      lastErrorMsg = msg;

      if (isAuthError(msg)) {
        logEvent("error", "gemini_auth_rejected", { task: params.task, model });
        throw new AppError(
          "GEMINI_API_KEY_INVALID",
          "Your GEMINI_API_KEY was rejected by Google AI. Verify the key in .env and restart the server.",
          401,
        );
      }

      if (isRateLimitError(err)) {
        sawRateLimit = true;
      }

      logEvent("warn", "gemini_call_retry_or_fallback", {
        task: params.task,
        promptVersion: params.promptVersion,
        model,
        reason: msg.slice(0, 140),
      });

      if (isModelNotFoundError(msg)) {
        continue;
      }
      await sleep(180 + Math.floor(Math.random() * 180));
    }
  }

  if (sawRateLimit) {
    throw new AppError(
      "AI_RATE_LIMITED",
      "Gemini API rate limit reached across configured models. Wait a few seconds and try again.",
      429,
    );
  }

  throw new AppError(
    "AI_SERVICE_UNAVAILABLE",
    `Gemini could not complete this request right now (${lastErrorMsg.slice(0, 80) || "upstream error"}). Please retry.`,
    503,
  );
}

// ============================================================================
// Strict Structured Output Schemas
// ============================================================================

const DIAGNOSIS_JSON_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    grade_level: { type: Type.STRING },
    topic: { type: Type.STRING },
    extracted_problem: { type: Type.STRING },
    student_steps: { type: Type.ARRAY, items: { type: Type.STRING } },
    first_wrong_step: { type: Type.STRING },
    misconception_slug: { type: Type.STRING },
    misconception_label: { type: Type.STRING },
    friendly_summary: { type: Type.STRING },
    classmate_opening: { type: Type.STRING },
  },
  required: [
    "grade_level",
    "topic",
    "extracted_problem",
    "student_steps",
    "first_wrong_step",
    "misconception_slug",
    "misconception_label",
    "friendly_summary",
    "classmate_opening",
  ],
};

const CLASSMATE_TURN_JSON_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    reply: { type: Type.STRING },
    clarity_delta: { type: Type.INTEGER },
    mastery_unlocked: { type: Type.BOOLEAN },
    concept_summary: { type: Type.STRING },
    next_practice: {
      type: Type.OBJECT,
      properties: {
        problem_prompt: { type: Type.STRING },
        canonical_answer: { type: Type.STRING },
        answer_type: {
          type: Type.STRING,
          enum: ["rational", "algebraic", "roots", "trig_exact"],
        },
        hint: { type: Type.STRING },
      },
      required: ["problem_prompt", "canonical_answer", "answer_type", "hint"],
    },
  },
  required: ["reply", "clarity_delta", "mastery_unlocked"],
};

const PRACTICE_JSON_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    problem_prompt: { type: Type.STRING },
    canonical_answer: { type: Type.STRING },
    answer_type: {
      type: Type.STRING,
      enum: ["rational", "algebraic", "roots", "trig_exact"],
    },
    hint: { type: Type.STRING },
  },
  required: ["problem_prompt", "canonical_answer", "answer_type", "hint"],
};

const SEMANTIC_EQUIV_JSON_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    equivalent: { type: Type.BOOLEAN },
    explanation: { type: Type.STRING },
  },
  required: ["equivalent", "explanation"],
};

const SIMILAR_LADDER_JSON_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    grade_level: { type: Type.STRING },
    topic: { type: Type.STRING },
    misconception_slug: { type: Type.STRING },
    misconception_label: { type: Type.STRING },
    questions: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          difficulty: { type: Type.STRING, enum: ["easy", "medium", "hard", "boss"] },
          title: { type: Type.STRING },
          problem_prompt: { type: Type.STRING },
          why_similar: { type: Type.STRING },
          hint: { type: Type.STRING },
          scaffold_steps: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                step_number: { type: Type.INTEGER },
                prompt: { type: Type.STRING },
                placeholder: { type: Type.STRING },
                expected_answer: { type: Type.STRING },
                answer_type: {
                  type: Type.STRING,
                  enum: ["rational", "algebraic", "roots", "trig_exact"],
                },
                hint: { type: Type.STRING },
              },
              required: ["step_number", "prompt", "expected_answer", "answer_type", "hint"],
            },
          },
          trap_answers: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                wrong_answer: { type: Type.STRING },
                answer_type: {
                  type: Type.STRING,
                  enum: ["rational", "algebraic", "roots", "trig_exact"],
                },
                diagnosis: { type: Type.STRING },
                misconception_slug: { type: Type.STRING },
              },
              required: ["wrong_answer", "answer_type", "diagnosis", "misconception_slug"],
            },
          },
          step_by_step_solution: { type: Type.STRING },
          canonical_answer: { type: Type.STRING },
          answer_type: {
            type: Type.STRING,
            enum: ["rational", "algebraic", "roots", "trig_exact"],
          },
        },
        required: [
          "difficulty",
          "title",
          "problem_prompt",
          "why_similar",
          "hint",
          "step_by_step_solution",
          "canonical_answer",
          "answer_type",
        ],
      },
    },
  },
  required: ["grade_level", "topic", "misconception_slug", "misconception_label", "questions"],
};

// ============================================================================
// Pure Live-LLM Public Domain Functions (Zero Hardcoded Fallbacks!)
// ============================================================================

export async function diagnoseStudentWork(params: {
  language: SupportedLanguage;
  typedWork?: string;
  imageBytes?: Uint8Array;
  imageMimeType?: string;
}): Promise<{ diagnosis: DiagnosisOutput; aiMode: AiExecutionMode }> {
  const { version, prompt } = buildDiagnosisPrompt({
    language: params.language,
    typedWork: params.typedWork,
  });

  const live = await callGeminiStructured({
    task: "diagnosis",
    promptVersion: version,
    prompt,
    responseSchema: DIAGNOSIS_JSON_SCHEMA,
    parseOutput: (raw) => DiagnosisOutputSchema.parse(raw),
    inlineImage:
      params.imageBytes && params.imageMimeType
        ? { bytes: params.imageBytes, mimeType: params.imageMimeType }
        : undefined,
  });

  return { diagnosis: live.data, aiMode: "gemini" };
}

export async function generateClassmateTurn(params: {
  language: SupportedLanguage;
  gradeLevel: string;
  topic: string;
  extractedProblem: string;
  firstWrongStep: string;
  misconceptionSlug: string;
  clarityScore: number;
  history: Array<{ sender: "student" | "ai_classmate"; content: string }>;
  strictConstraintNote?: string;
}): Promise<{ turn: ClassmateTurnOutput; aiMode: AiExecutionMode }> {
  const { version, prompt } = buildClassmatePrompt({
    language: params.language,
    gradeLevel: params.gradeLevel,
    topic: params.topic,
    extractedProblem: params.extractedProblem,
    firstWrongStep: params.firstWrongStep,
    misconceptionSlug: params.misconceptionSlug,
    clarityScore: params.clarityScore,
    history: params.history,
    strictConstraintNote: params.strictConstraintNote,
  });

  // gemini-3.5-flash-lite keeps conversational chat replies super crisp (~1.1s)
  const live = await callGeminiStructured({
    task: "chat",
    promptVersion: version,
    prompt,
    responseSchema: CLASSMATE_TURN_JSON_SCHEMA,
    parseOutput: (raw) => ClassmateTurnOutputSchema.parse(raw),
  });

  return { turn: live.data, aiMode: "gemini" };
}

const INDEPENDENT_SOLVE_JSON_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    final_answer: { type: Type.STRING },
  },
  required: ["final_answer"],
};

export async function generateFreshPracticeProblem(params: {
  language: SupportedLanguage;
  gradeLevel: string;
  topic: string;
  extractedProblem: string;
  misconceptionSlug: string;
}): Promise<{ practice: PracticeGenerated; aiMode: AiExecutionMode }> {
  const { version, prompt } = buildPracticePrompt({
    language: params.language,
    gradeLevel: params.gradeLevel,
    topic: params.topic,
    extractedProblem: params.extractedProblem,
    misconceptionSlug: params.misconceptionSlug,
  });

  const verified = await generateAndVerifyProblem({
    label: "fresh_practice",
    maxRegenerations: 2,
    generate: async () => {
      const live = await callGeminiStructured({
        task: "chat",
        promptVersion: version,
        prompt,
        responseSchema: PRACTICE_JSON_SCHEMA,
        parseOutput: (raw) => PracticeGeneratedSchema.parse(raw),
      });
      return live.data;
    },
    solveIndependently: async (problemPrompt, answerType) => {
      const solvePrompt = [
        "Solve this Class 6–10 NCERT math problem independently from scratch.",
        `Problem: ${problemPrompt}`,
        `Output ONLY final_answer as pure symbolic math (${answerType}) with NO units or words.`,
      ].join("\n");
      const solved = await callGeminiStructured({
        task: "grading",
        promptVersion: "independent_solve.v1",
        prompt: solvePrompt,
        responseSchema: INDEPENDENT_SOLVE_JSON_SCHEMA,
        parseOutput: (raw) => {
          const obj = raw as { final_answer?: unknown };
          if (typeof obj?.final_answer !== "string" || !obj.final_answer.trim()) {
            throw new Error("EMPTY_INDEPENDENT_ANSWER");
          }
          return obj.final_answer.trim();
        },
      });
      return solved.data;
    },
  });

  return { practice: verified, aiMode: "gemini" };
}

export async function verifySemanticEquivalence(params: {
  problem: string;
  studentAnswer: string;
  canonicalAnswer: string;
  answerType: PracticeAnswerType;
  language: SupportedLanguage;
}): Promise<{ equivalent: boolean; explanation: string }> {
  const { version, prompt } = buildSemanticEquivalencePrompt({
    problem: params.problem,
    canonicalAnswer: params.canonicalAnswer,
    answerType: params.answerType,
    studentAnswer: params.studentAnswer,
    language: params.language,
  });

  const live = await callGeminiStructured({
    task: "grading",
    promptVersion: version,
    prompt,
    responseSchema: SEMANTIC_EQUIV_JSON_SCHEMA,
    parseOutput: (raw) => SemanticEquivalenceSchema.parse(raw),
  });

  return live.data;
}

export async function generateSimilarLadderWithAi(params: {
  sourceQuestion: string;
  gradeLevel?: string;
  topic?: string;
  misconceptionSlug?: string;
  misconceptionLabel?: string;
  language: SupportedLanguage;
  variationSeed: number;
  imageBytes?: Uint8Array;
  imageMimeType?: string;
}): Promise<{ ladder: GeneratedLadderOutput; aiMode: AiExecutionMode }> {
  const preDna = analyzeQuestionDna(params.sourceQuestion, {
    topic: params.topic,
    misconceptionSlug: params.misconceptionSlug,
    gradeLevel: params.gradeLevel,
  });
  const detectedDnaSummary = `${preDna.topic} | subtype=${preDna.subtype} | variable=${preDna.variable} | operator=${preDna.operator} | tags=[${preDna.tags.join(", ")}]`;

  let repairNote: string | undefined;

  for (let pass = 0; pass < 2; pass++) {
    const { version, prompt } = buildSimilarLadderPrompt({
      language: params.language,
      sourceQuestion: params.sourceQuestion,
      gradeLevel: params.gradeLevel ?? preDna.gradeLevel,
      topic: params.topic ?? preDna.topic,
      misconceptionSlug: params.misconceptionSlug,
      detectedDnaSummary,
      repairNote,
      variationSeed: params.variationSeed,
    });

    const live = await callGeminiStructured({
      task: params.imageBytes ? "diagnosis" : "chat",
      promptVersion: version,
      prompt,
      responseSchema: SIMILAR_LADDER_JSON_SCHEMA,
      parseOutput: (raw) => SimilarLadderOutputSchema.parse(raw),
      inlineImage:
        params.imageBytes && params.imageMimeType
          ? { bytes: params.imageBytes, mimeType: params.imageMimeType }
          : undefined,
    });

    const ordered = (["easy", "medium", "hard", "boss"] as const).map((diff, idx) => {
      const found =
        live.data.questions.find((q) => q.difficulty === diff) ?? live.data.questions[idx]!;
      return {
        ...found,
        level_order: (idx + 1) as 1 | 2 | 3 | 4,
        difficulty: diff,
      };
    });

    const invalidLevels = ordered
      .filter((q) => !gradeMathAnswer(q.canonical_answer, q.canonical_answer, q.answer_type).correct)
      .map((q) => `${q.difficulty} ("${q.canonical_answer}")`);

    if (invalidLevels.length === 0) {
      const finalDna = analyzeQuestionDna(params.sourceQuestion, {
        topic: live.data.topic,
        misconceptionSlug: live.data.misconception_slug,
        gradeLevel: live.data.grade_level,
      });
      return {
        ladder: {
          grade_level: live.data.grade_level,
          topic: live.data.topic,
          misconception_slug: live.data.misconception_slug,
          misconception_label: live.data.misconception_label,
          dna: finalDna,
          questions: [ordered[0]!, ordered[1]!, ordered[2]!, ordered[3]!],
        },
        aiMode: "gemini",
      };
    }

    logEvent("warn", "gemini_ladder_canonical_repair_retry", {
      pass,
      invalidLevels,
    });
    repairNote = `Previous attempt had non-symbolic canonical_answer values on: ${invalidLevels.join(", ")}. Output pure symbolic math only with NO units, labels, or words.`;
  }

  throw new AppError(
    "AI_INVALID_MATH_OUTPUT",
    "Gemini produced an ungradable math format for this prompt. Click 'Build 4-Tier Ladder' once more to regenerate.",
    502,
  );
}
