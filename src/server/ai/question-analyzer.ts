export type QuestionFamily =
  | "lcm_hcf"
  | "fractions"
  | "algebraic_identities"
  | "linear_equations"
  | "quadratic_equations"
  | "trigonometry"
  | "ap"
  | "exponents"
  | "percentages_ratios"
  | "geometry_mensuration";

export interface QuestionDna {
  family: QuestionFamily;
  subtype: string;
  variable: string;
  operator: "+" | "-" | "*" | "/";
  extractedNumbers: number[];
  gradeLevel: string;
  topic: string;
  tags: string[];
}

const RESERVED_WORDS = new Set([
  "find",
  "the",
  "of",
  "and",
  "lcm",
  "hcf",
  "gcd",
  "add",
  "sub",
  "subtract",
  "multiply",
  "divide",
  "expand",
  "simplify",
  "evaluate",
  "compute",
  "solve",
  "for",
  "sin",
  "cos",
  "tan",
  "cot",
  "sec",
  "cosec",
  "sqrt",
  "pi",
  "term",
  "sum",
  "ap",
  "if",
  "is",
  "in",
  "to",
  "by",
  "an",
  "or",
  "from",
  "with",
  "area",
  "find",
  "ratio",
  "percent",
  "roots",
  "linear",
  "quadratic",
  "equation",
]);

function extractVariable(raw: string): string {
  // 1. Prefer variable inside parentheses or next to ^2 / coefficient: (y - 4)^2, 5m - 12 = 18
  const coeffMatch = raw.match(/\b\d+\s*([a-z])\b/i);
  if (coeffMatch?.[1] && !RESERVED_WORDS.has(coeffMatch[1].toLowerCase())) {
    return coeffMatch[1].toLowerCase();
  }
  const parenMatch = raw.match(/\(\s*\d*\s*([a-z])\s*[+\-]/i);
  if (parenMatch?.[1] && !RESERVED_WORDS.has(parenMatch[1].toLowerCase())) {
    return parenMatch[1].toLowerCase();
  }
  const powerMatch = raw.match(/\b([a-z])\s*(\^|²|³)/i);
  if (powerMatch?.[1] && !RESERVED_WORDS.has(powerMatch[1].toLowerCase())) {
    return powerMatch[1].toLowerCase();
  }
  // 2. Single-letter variable token like "solve for p" or "k + 5 = 9"
  const tokens = raw.match(/\b[a-z]\b/gi) ?? [];
  for (const t of tokens) {
    const low = t.toLowerCase();
    if (low !== "a" && low !== "i") return low;
  }
  return "x";
}

function extractNumbers(raw: string): number[] {
  const matches = raw.match(/\d+(?:\.\d+)?/g) ?? [];
  return matches
    .map(Number)
    .filter((n) => Number.isFinite(n))
    .slice(0, 8);
}

export function analyzeQuestionDna(
  sourceQuestion: string,
  hints?: { topic?: string; misconceptionSlug?: string; gradeLevel?: string },
): QuestionDna {
  const q = sourceQuestion.trim();
  const qLower = q.toLowerCase();
  const combined = `${qLower} ${(hints?.topic ?? "").toLowerCase()} ${(hints?.misconceptionSlug ?? "").toLowerCase()}`;
  const extractedNumbers = extractNumbers(q);
  const variable = extractVariable(q);

  // 1. LCM & HCF
  if (/\b(lcm|hcf|gcd|prime factor|multiple|ल\.स|म\.स|लसावि|मसावि)\b/.test(combined)) {
    const asksHcf =
      /\b(hcf|gcd|highest common factor|मसावि|म\.स)\b/.test(qLower) &&
      !/find\s+(the\s+)?lcm/.test(qLower);
    const subtype = asksHcf ? "hcf" : "lcm";
    const numTag =
      extractedNumbers.length >= 2
        ? `Mirroring ${extractedNumbers[0]} & ${extractedNumbers[1]}`
        : "Prime Factorisation";
    return {
      family: "lcm_hcf",
      subtype,
      variable: "x",
      operator: "*",
      extractedNumbers,
      gradeLevel: hints?.gradeLevel ?? "Class 6",
      topic: "LCM & HCF",
      tags: [asksHcf ? "HCF (Highest Common Factor)" : "LCM (Least Common Multiple)", numTag, "Class 6"],
    };
  }

  // 2. Trigonometry
  if (/\b(sin|cos|tan|cot|sec|cosec|trig|त्रिकोणमिति)\b/.test(combined)) {
    const hasSquare = /\^2|²|sin2|cos2|tan2/.test(qLower);
    const hasMinus = /[-−]/.test(q);
    const subtype = hasSquare ? "squared_identity" : hasMinus ? "diff_angles" : "sum_angles";
    return {
      family: "trigonometry",
      subtype,
      variable: "x",
      operator: hasMinus ? "-" : "+",
      extractedNumbers,
      gradeLevel: hints?.gradeLevel ?? "Class 10",
      topic: "Trigonometry",
      tags: [
        "Trigonometric Ratios",
        hasSquare ? "Squared Ratios" : hasMinus ? "Angle Difference" : "Standard Angles",
        "Class 10",
      ],
    };
  }

  // 3. Arithmetic Progressions
  if (/\b(ap|arithmetic progression|nth term|common difference|s_n|समांतर)\b/.test(combined)) {
    const asksSum = /\b(sum|s_n|total)\b/.test(qLower);
    return {
      family: "ap",
      subtype: asksSum ? "sum_n_terms" : "nth_term",
      variable: "n",
      operator: "+",
      extractedNumbers,
      gradeLevel: hints?.gradeLevel ?? "Class 10",
      topic: "Arithmetic Progressions (AP)",
      tags: ["Arithmetic Progression", asksSum ? "Series Sum (Sₙ)" : "nth Term (aₙ)", "Class 10"],
    };
  }

  // 4. Quadratic Equations
  if (
    /\b(quadratic|roots|factori[sz]e|द्विघात|वर्गसमीकरण)\b/.test(combined) ||
    /[a-z]\s*(\^2|²).*=/.test(qLower)
  ) {
    const isFactored = /\([^)]+\)\s*\([^)]+\)\s*=\s*0/.test(q);
    const isPureSquare = /^[a-z]\s*(\^2|²)\s*=\s*\d+/i.test(q.replace(/^solve\s+/i, "").trim());
    const subtype = isFactored ? "factored" : isPureSquare ? "pure_square" : "monic_trinomial";
    return {
      family: "quadratic_equations",
      subtype,
      variable,
      operator: /[-−]/.test(q) ? "-" : "+",
      extractedNumbers,
      gradeLevel: hints?.gradeLevel ?? "Class 10",
      topic: "Quadratic Equations",
      tags: ["Quadratic Roots", `Variable ${variable}`, "Class 10"],
    };
  }

  // 5. Algebraic Identities
  if (
    /\b(expand|identity|identities|binomial|2ab|drops_middle_term|विस्तार|सर्वसमिका)\b/.test(
      combined,
    ) ||
    /\([a-z0-9\s+\-−]+\)\s*(\^2|²)/i.test(q) ||
    /\([^)]+\+\s*[^)]+\)\s*\([^)]+[-−]\s*[^)]+\)/.test(q)
  ) {
    const isDiffSquares =
      /\([^)]+\+[^)]+\)\s*\([^)]+[-−][^)]+\)/.test(q) ||
      /\([^)]+[-−][^)]+\)\s*\([^)]+\+[^)]+\)/.test(q);
    const isSquareDiff = /\([^)]*[-−][^)]*\)\s*(\^2|²)/.test(q);
    const subtype = isDiffSquares
      ? "diff_of_squares"
      : isSquareDiff
        ? "square_diff"
        : "square_sum";
    const op: "+" | "-" = isSquareDiff ? "-" : "+";
    return {
      family: "algebraic_identities",
      subtype,
      variable,
      operator: op,
      extractedNumbers,
      gradeLevel: hints?.gradeLevel ?? "Class 9",
      topic: "Algebraic Identities",
      tags: [
        isDiffSquares
          ? "Identity (a+b)(a−b)"
          : isSquareDiff
            ? "Identity (a−b)²"
            : "Identity (a+b)²",
        `Variable ${variable}`,
        `Sign '${op}'`,
      ],
    };
  }

  // 6. Exponents & Powers
  if (
    /\b(exponent|power|powers|index|indices|घातांक)\b/.test(combined) ||
    /\d+\s*\^\s*\d+\s*[*×÷/]\s*\d+\s*\^\s*\d+/.test(q)
  ) {
    const isDiv = /[÷/]/.test(q);
    return {
      family: "exponents",
      subtype: isDiv ? "quotient_law" : "product_law",
      variable: "m",
      operator: isDiv ? "/" : "*",
      extractedNumbers,
      gradeLevel: hints?.gradeLevel ?? "Class 8",
      topic: "Exponents & Powers",
      tags: ["Laws of Exponents", isDiv ? "Quotient Law" : "Product Law", "Class 8"],
    };
  }

  // 7. Linear Equations
  if (
    /\b(linear|transpose|solve for|equation|समीकरण)\b/.test(combined) ||
    (/[a-z]\s*[+\-−]\s*\d+\s*=/.test(qLower) && !/\^2|²/.test(qLower))
  ) {
    const hasMinus = /[a-z]\s*[-−]\s*\d+/.test(qLower);
    const hasBrackets = /\([^)]*[a-z][^)]*\)/i.test(q);
    const subtype = hasBrackets
      ? "brackets"
      : hasMinus
        ? "two_step_minus"
        : "two_step_plus";
    return {
      family: "linear_equations",
      subtype,
      variable,
      operator: hasMinus ? "-" : "+",
      extractedNumbers,
      gradeLevel: hints?.gradeLevel ?? "Class 8",
      topic: "Linear Equations",
      tags: [
        "Linear Equation",
        `Variable ${variable}`,
        hasMinus ? "Subtraction Transpose" : "Addition Transpose",
      ],
    };
  }

  // 8. Percentages & Ratios
  if (/\b(percent|%|ratio|proportion|discount|profit|loss|प्रतिशत|शेकडा|गुणोत्तर)\b/.test(combined)) {
    const isRatio = /\b(ratio|proportion|गुणोत्तर)\b|\d+\s*:\s*\d+/.test(qLower);
    return {
      family: "percentages_ratios",
      subtype: isRatio ? "ratio_share" : "percentage",
      variable: "x",
      operator: "*",
      extractedNumbers,
      gradeLevel: hints?.gradeLevel ?? "Class 7",
      topic: isRatio ? "Ratios" : "Percentages",
      tags: [isRatio ? "Ratios & Proportion" : "Percentages", "Class 7"],
    };
  }

  // 9. Geometry & Mensuration
  if (
    /\b(triangle|circle|area|perimeter|volume|surface|cuboid|cylinder|hypotenuse|pythagoras|coordinate|distance|geometry|mensuration|क्षेत्रफल)\b/.test(
      combined,
    )
  ) {
    return {
      family: "geometry_mensuration",
      subtype: /\b(pythagoras|hypotenuse|right)\b/.test(qLower) ? "pythagoras" : "mensuration",
      variable: "x",
      operator: "+",
      extractedNumbers,
      gradeLevel: hints?.gradeLevel ?? "Class 9",
      topic: "Geometry & Mensuration",
      tags: ["Geometry & Mensuration", "NCERT Formula Mastery"],
    };
  }

  // 10. Fractions (strictly preserves +, -, *, ÷!)
  if (
    /\b(fraction|denominator|numerator|adds_bottoms|भिन्न|अपूर्णांक)\b/.test(combined) ||
    /\d+\s*\/\s*\d+/.test(q)
  ) {
    const isDiv = /\b(divide|division)\b|÷|\/\s*\d+\s*\/\s*\d+/.test(qLower);
    const isMul = /\b(multiply|product)\b|\d+\s*\/\s*\d+\s*[*×]\s*\d+\s*\/\s*\d+/.test(qLower);
    const isSub =
      /\b(subtract|difference|minus)\b/.test(qLower) ||
      /\d+\s*\/\s*\d+\s*[-−]\s*\d+\s*\/\s*\d+/.test(q);
    const subtype = isDiv ? "divide" : isMul ? "multiply" : isSub ? "subtract" : "add";
    const op: "+" | "-" | "*" | "/" = isDiv ? "/" : isMul ? "*" : isSub ? "-" : "+";
    const opLabel = isDiv
      ? "Fraction Division (÷)"
      : isMul
        ? "Fraction Multiplication (×)"
        : isSub
          ? "Fraction Subtraction (−)"
          : "Fraction Addition (+)";

    return {
      family: "fractions",
      subtype,
      variable: "x",
      operator: op,
      extractedNumbers,
      gradeLevel: hints?.gradeLevel ?? "Class 7",
      topic: "Fractions",
      tags: [opLabel, "Unlike Denominators", "Class 7"],
    };
  }

  return {
    family: "algebraic_identities",
    subtype: "square_sum",
    variable,
    operator: "+",
    extractedNumbers,
    gradeLevel: hints?.gradeLevel ?? "Class 9",
    topic: "Algebraic Identities",
    tags: ["Identity (a+b)²", `Variable ${variable}`, "Class 9"],
  };
}
