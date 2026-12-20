import type { SupportedLanguage } from "@/lib/samples";
import {
  evaluateExactRational,
  normalizeDigitsAndOperators,
} from "@/server/grading/math-grader";
import type { ClassmateTurnOutput } from "@/server/validation/schemas";

export interface GuardrailValidationResult {
  ok: boolean;
  reason?: "false_arithmetic" | "answer_leak";
  detail?: string;
}

function compactMathKey(raw: string): string {
  return normalizeDigitsAndOperators(raw)
    .replace(/\\frac\{([^{}]+)\}\{([^{}]+)\}/g, "($1)/($2)")
    .replace(/\\times/g, "*")
    .replace(/\\div/g, "/")
    .replace(/\\text\{[^{}]*\}/g, "")
    .replace(/\$/g, "")
    .replace(/\s+/g, "")
    .toLowerCase();
}

function buildAllowedIntentionalMisconceptionKeys(
  extractedProblem: string,
  firstWrongStep: string,
): Set<string> {
  const keys = new Set<string>();
  const cleanWrong = compactMathKey(firstWrongStep);
  const cleanProb = compactMathKey(extractedProblem);

  if (cleanWrong) {
    keys.add(cleanWrong);
    if (cleanWrong.startsWith("=") && cleanProb) {
      keys.add(`${cleanProb}${cleanWrong}`);
    }
    // Also allow each chained equality pair within firstWrongStep (e.g., a=b=c -> a=b, b=c, a=c)
    const parts = cleanWrong.split("=").filter(Boolean);
    if (cleanProb && parts.length >= 1) {
      for (const p of parts) {
        keys.add(`${cleanProb}=${p}`);
      }
    }
    for (let i = 0; i < parts.length; i++) {
      for (let j = i + 1; j < parts.length; j++) {
        keys.add(`${parts[i]}=${parts[j]}`);
      }
    }
  }
  return keys;
}

const GIVEAWAY_PHRASE_RE =
  /\b(the correct answer is|the right answer is|final answer is|correct formula is)\b|(सही उत्तर.*है|बरोबर उत्तर.*आहे)/i;

// Matches standalone numeric arithmetic equations like "3/6 + 2/6 = 6/6" or "2 + 2 = 5"
const NUMERIC_EQUATION_RE =
  /([0-9]+(?:\s*[+\-*/]\s*[0-9]+)+)\s*=\s*([0-9]+(?:\s*[+\-*/]\s*[0-9]+)*)/g;

export function validateClassmateReply(params: {
  reply: string;
  firstWrongStep: string;
  extractedProblem: string;
  masteryUnlocked: boolean;
  forbiddenAnswers?: string[];
}): GuardrailValidationResult {
  const allowedWrongKeys = buildAllowedIntentionalMisconceptionKeys(
    params.extractedProblem,
    params.firstWrongStep,
  );

  // 1. Premature answer-leak check (only while student has not yet unlocked mastery)
  if (!params.masteryUnlocked) {
    if (GIVEAWAY_PHRASE_RE.test(params.reply)) {
      return {
        ok: false,
        reason: "answer_leak",
        detail: "Reply used direct answer-giveaway phrasing before mastery was unlocked.",
      };
    }

    for (const ans of params.forbiddenAnswers ?? []) {
      const cleanAns = compactMathKey(ans);
      if (cleanAns.length >= 3 && !allowedWrongKeys.has(cleanAns)) {
        const replyCompact = compactMathKey(params.reply);
        if (replyCompact.includes(`=${cleanAns}`) || replyCompact.includes(`is${cleanAns}`)) {
          return {
            ok: false,
            reason: "answer_leak",
            detail: "Reply leaked a forbidden canonical answer before mastery.",
          };
        }
      }
    }
  }

  // 2. Inline numeric arithmetic check (explicitly exempting the session's first_wrong_step!)
  const normalizedReply = normalizeDigitsAndOperators(
    params.reply.replace(/\\frac\{([^{}]+)\}\{([^{}]+)\}/g, "$1/$2"),
  );

  for (const match of normalizedReply.matchAll(NUMERIC_EQUATION_RE)) {
    const fullEq = match[0]!;
    const lhs = match[1]!;
    const rhs = match[2]!;
    const eqKey = compactMathKey(fullEq);

    // Explicit exception per ADR-014 / User Adjustment #1:
    // Allow repeating or referencing the student's intentional misconception!
    const isIntentionalWrongStep = [...allowedWrongKeys].some(
      (allowed) => allowed.includes(eqKey) || eqKey.includes(allowed),
    );
    if (isIntentionalWrongStep) {
      continue;
    }

    try {
      const lhsVal = evaluateExactRational(lhs);
      const rhsVal = evaluateExactRational(rhs);
      if (lhsVal.num !== rhsVal.num || lhsVal.den !== rhsVal.den) {
        return {
          ok: false,
          reason: "false_arithmetic",
          detail: `Unrelated false arithmetic detected: ${fullEq}`,
        };
      }
    } catch {
      // Ignore non-rational algebraic snippets
    }
  }

  return { ok: true };
}

export function getSafeClassmateFallbackLine(
  language: SupportedLanguage,
  topic: string,
): string {
  if (language === "hi") {
    return `रुको, मैं अभी भी ${topic} के इस चरण पर थोड़ा उलझा हुआ हूँ—क्या तुम एक छोटे उदाहरण से समझा सकते हो कि मेरा तरीका क्यों काम नहीं करता?`;
  }
  if (language === "mr") {
    return `थांब, मला अजूनही ${topic} मधील या पायरीबद्दल थोडा गोंधळ होतोय—माझी पद्धत का चुकते ते एका छोट्या उदाहरणाने समजावून सांगशील का?`;
  }
  return `Wait, I'm still puzzling over that step in ${topic}—can you show me with a tiny example why my shortcut breaks?`;
}

export async function enforceClassmateGuardrails(params: {
  initial: ClassmateTurnOutput;
  firstWrongStep: string;
  extractedProblem: string;
  topic: string;
  language: SupportedLanguage;
  forbiddenAnswers?: string[];
  regenerateOnce: (failureReason: "false_arithmetic" | "answer_leak") => Promise<ClassmateTurnOutput>;
}): Promise<ClassmateTurnOutput & { usedGuardrailFallback: boolean }> {
  const firstCheck = validateClassmateReply({
    reply: params.initial.reply,
    firstWrongStep: params.firstWrongStep,
    extractedProblem: params.extractedProblem,
    masteryUnlocked: params.initial.mastery_unlocked,
    forbiddenAnswers: params.forbiddenAnswers,
  });

  if (firstCheck.ok) {
    return { ...params.initial, usedGuardrailFallback: false };
  }

  // Regenerate at most once with stricter constraint
  const retried = await params.regenerateOnce(firstCheck.reason!);
  const secondCheck = validateClassmateReply({
    reply: retried.reply,
    firstWrongStep: params.firstWrongStep,
    extractedProblem: params.extractedProblem,
    masteryUnlocked: retried.mastery_unlocked,
    forbiddenAnswers: params.forbiddenAnswers,
  });

  if (secondCheck.ok) {
    return { ...retried, usedGuardrailFallback: false };
  }

  return {
    reply: getSafeClassmateFallbackLine(params.language, params.topic),
    clarity_delta: 0,
    mastery_unlocked: false,
    usedGuardrailFallback: true,
  };
}
