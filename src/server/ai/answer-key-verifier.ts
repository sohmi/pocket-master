import { AppError } from "@/lib/errors";
import { logEvent } from "@/lib/logger";
import { gradeMathAnswer } from "@/server/grading/math-grader";
import type { PracticeAnswerType } from "@/server/validation/schemas";

export interface VerifiableGeneratedProblem {
  problem_prompt: string;
  canonical_answer: string;
  answer_type: PracticeAnswerType;
}

/**
 * Generates a problem and independently asks the model to solve ONLY `problem_prompt`
 * (never showing the first canonical_answer), then compares with `gradeMathAnswer`.
 * On mismatch, regenerates up to `maxRegenerations` (default 2). If still mismatching,
 * rejects with a friendly 422 error so a bad LLM key never misgrades a student.
 */
export async function generateAndVerifyProblem<T extends VerifiableGeneratedProblem>(params: {
  generate: (attempt: number) => Promise<T>;
  solveIndependently: (problemPrompt: string, answerType: PracticeAnswerType) => Promise<string>;
  maxRegenerations?: number;
  label?: string;
}): Promise<T> {
  const maxRegenerations = params.maxRegenerations ?? 2;

  for (let attempt = 0; attempt <= maxRegenerations; attempt++) {
    const candidate = await params.generate(attempt);
    const cleanedCanonical = candidate.canonical_answer.replace(/^[a-zA-Z]\s*=\s*/, "").trim();
    const canonicalToCheck =
      gradeMathAnswer(candidate.canonical_answer, candidate.canonical_answer, candidate.answer_type).correct
        ? candidate.canonical_answer
        : cleanedCanonical;

    let independentAnswer = "";
    try {
      independentAnswer = (
        await params.solveIndependently(candidate.problem_prompt, candidate.answer_type)
      )
        .replace(/^[a-zA-Z]\s*=\s*/, "")
        .trim();
    } catch (err) {
      logEvent("warn", "answer_key_independent_solve_error", {
        label: params.label ?? "problem",
        attempt,
        reason: err instanceof Error ? err.message.slice(0, 100) : "unknown",
      });
      continue;
    }

    const comparison = gradeMathAnswer(
      independentAnswer,
      canonicalToCheck,
      candidate.answer_type,
    );

    if (comparison.correct) {
      return {
        ...candidate,
        canonical_answer: canonicalToCheck,
      };
    }

    logEvent("warn", "answer_key_mismatch_regenerating", {
      label: params.label ?? "problem",
      attempt,
      answerType: candidate.answer_type,
    });
  }

  throw new AppError(
    "PROBLEM_VERIFICATION_FAILED",
    "Couldn't verify this problem, try another.",
    422,
  );
}
