import { normalizeDigitsAndOperators } from "@/server/grading/math-grader";
import type { PracticeAnswerType } from "@/server/validation/schemas";

export interface SimplifiedFormCheckResult {
  simplified: boolean;
  feedback?: string;
}

function stripPromptWrapper(prompt: string): string {
  return normalizeDigitsAndOperators(
    prompt
      .replace(/\$/g, "")
      .replace(/\\text\{[^}]*\}/g, " ")
      .replace(/\\(?:left|right)\b/g, "")
      .replace(/\\frac\{([^{}]+)\}\{([^{}]+)\}/g, "($1)/($2)")
      .replace(/^(?:expand|simplify|compute|evaluate|calculate|find|solve(?:\s+for\s+[a-zA-Z])?)[:\s]+/i, "")
      .replace(/\.$/, ""),
  ).trim();
}

function gcdNum(a: number, b: number): number {
  let x = Math.abs(a);
  let y = Math.abs(b);
  while (y !== 0) {
    const t = x % y;
    x = y;
    y = t;
  }
  return x || 1;
}

/**
 * Shared final-form verifier used by Notebook Scratchpad, Practice Ladder, and Prove-It paths.
 * Prevents unexpanded expressions like `(x+3)^2`, uncombined like terms like `x^2 + 3x + 3x + 9`,
 * unevaluated arithmetic like `3/6 + 2/6`, or unreduced fractions like `2/4` from passing as final answers.
 */
export function checkSimplifiedForm(params: {
  studentInput: string;
  problemPrompt: string;
  canonicalAnswer: string;
  answerType: PracticeAnswerType;
  normalised?: string;
}): SimplifiedFormCheckResult {
  const cleaned = params.studentInput.trim().replace(/^=\s*/, "").trim();
  const normStep = normalizeDigitsAndOperators(cleaned.replace(/^[a-zA-Z]\s*=\s*/, ""));
  const normPrompt = stripPromptWrapper(params.problemPrompt);

  // 1. Literally re-typed the unsimplified question itself (e.g., `(x+3)^2` for `Expand (x+3)^2`)
  const compactStep = normStep.replace(/\s+/g, "");
  const compactPrompt = normPrompt.replace(/\s+/g, "");
  if (compactPrompt.length > 0 && compactStep === compactPrompt) {
    return {
      simplified: false,
      feedback: "Right idea, now simplify fully—write out the expanded/evaluated result instead of repeating the question.",
    };
  }

  // 2. Algebraic expressions: disallow unexpanded parentheses or uncombined like terms
  if (params.answerType === "algebraic") {
    const hasParens = /[()]/.test(normStep);
    if (hasParens) {
      return {
        simplified: false,
        feedback: "Right idea, now simplify fully—expand the brackets and combine like terms.",
      };
    }

    // Split into signed additive terms (e.g. x^2, +3x, +3x, +9) and check for duplicate variable-degree buckets
    const compact = normStep.replace(/\s+/g, "");
    const rawTerms = compact.match(/[+-]?[^+-]+/g) ?? [];
    const seenSignatures = new Set<string>();
    for (const term of rawTerms) {
      const unsigned = term.replace(/^[+-]/, "");
      // Canonical signature of the variable/exponent part (empty string for pure constants)
      const varPart = unsigned.replace(/^\d+(?:\.\d+)?/, "");
      if (seenSignatures.has(varPart)) {
        return {
          simplified: false,
          feedback: "Right idea, now simplify fully—combine the like terms into simplest form.",
        };
      }
      seenSignatures.add(varPart);
    }
  }

  // 3. Rational numbers/fractions: disallow unevaluated arithmetic operators or unreduced fractions (e.g. 2/4)
  if (params.answerType === "rational") {
    const withoutLeadingSign = normStep.replace(/^[+-]\s*/, "");
    const hasBinaryOp = /[+*]|(?<!^)-/.test(withoutLeadingSign);
    if (hasBinaryOp) {
      return {
        simplified: false,
        feedback: "Right idea, now simplify fully—evaluate the arithmetic into a single reduced value.",
      };
    }

    const fracMatch = withoutLeadingSign.match(/^(\d+)\s*\/\s*(\d+)$/);
    if (fracMatch) {
      const num = Number(fracMatch[1]);
      const den = Number(fracMatch[2]);
      if (den === 1 || (Number.isFinite(num) && Number.isFinite(den) && gcdNum(num, den) > 1)) {
        return {
          simplified: false,
          feedback: "Right idea, now simplify fully—reduce the fraction to lowest terms.",
        };
      }
    }
  }

  return { simplified: true };
}
