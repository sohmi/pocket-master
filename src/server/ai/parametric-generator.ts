import type { SupportedLanguage } from "@/lib/samples";
import { analyzeQuestionDna, type QuestionDna } from "@/server/ai/question-analyzer";
import type { PracticeAnswerType } from "@/server/validation/schemas";

export interface ScaffoldStep {
  step_number: number;
  prompt: string;
  placeholder: string;
  expected_answer: string;
  answer_type: PracticeAnswerType;
  hint: string;
}

export interface TrapAnswer {
  wrong_answer: string;
  answer_type: PracticeAnswerType;
  diagnosis: string;
  misconception_slug: string;
}

export interface GeneratedLadderQuestion {
  level_order: 1 | 2 | 3 | 4;
  difficulty: "easy" | "medium" | "hard" | "boss";
  title: string;
  problem_prompt: string;
  why_similar: string;
  hint: string;
  scaffold_steps: ScaffoldStep[];
  trap_answers: TrapAnswer[];
  step_by_step_solution: string;
  canonical_answer: string;
  answer_type: PracticeAnswerType;
}

export interface GeneratedLadderOutput {
  grade_level: string;
  topic: string;
  misconception_slug: string;
  misconception_label: string;
  dna: QuestionDna;
  questions: [
    GeneratedLadderQuestion,
    GeneratedLadderQuestion,
    GeneratedLadderQuestion,
    GeneratedLadderQuestion,
  ];
}

function gcd(a: number, b: number): number {
  let x = Math.abs(a);
  let y = Math.abs(b);
  while (y !== 0) {
    const t = x % y;
    x = y;
    y = t;
  }
  return x || 1;
}

function lcm(a: number, b: number): number {
  return Math.abs(a * b) / gcd(a, b);
}

function simplifyFrac(num: number, den: number): string {
  const g = gcd(num, den);
  const sn = num / g;
  const sd = den / g;
  return sd === 1 ? `${sn}` : `${sn}/${sd}`;
}

function pick<T>(arr: readonly T[], seed: number, offset = 0): T {
  const idx = Math.abs(seed + offset - 1) % arr.length;
  return arr[idx]!;
}

function loc(lang: SupportedLanguage, en: string, hi: string, mr: string): string {
  if (lang === "hi") return hi;
  if (lang === "mr") return mr;
  return en;
}

export function generateParametricSimilarLadder(params: {
  sourceQuestion: string;
  gradeLevel?: string;
  topic?: string;
  misconceptionSlug?: string;
  misconceptionLabel?: string;
  language: SupportedLanguage;
  variationSeed?: number;
}): GeneratedLadderOutput {
  const seed = Math.max(1, params.variationSeed ?? 1);
  const lang = params.language;
  const dna = analyzeQuestionDna(params.sourceQuestion, {
    topic: params.topic,
    misconceptionSlug: params.misconceptionSlug,
    gradeLevel: params.gradeLevel,
  });

  // =========================================================================
  // 1. LCM & HCF (Strictly preserves HCF vs LCM!)
  // =========================================================================
  if (dna.family === "lcm_hcf") {
    const isHcf = dna.subtype === "hcf";
    const easyPair = pick(
      [
        [6, 9],
        [4, 6],
        [8, 12],
        [6, 10],
      ] as const,
      seed,
    );
    const medPair = pick(
      [
        [18, 30],
        [15, 20],
        [14, 21],
        [16, 24],
      ] as const,
      seed,
    );
    const hardTriple = pick(
      [
        [12, 18, 24],
        [8, 12, 16],
        [15, 25, 35],
        [10, 15, 20],
      ] as const,
      seed,
    );
    const bossTuple = pick(
      [
        { lcmVal: 60, hcfVal: 5, a: 15, b: 20 },
        { lcmVal: 72, hcfVal: 6, a: 18, b: 24 },
        { lcmVal: 84, hcfVal: 7, a: 21, b: 28 },
        { lcmVal: 90, hcfVal: 3, a: 15, b: 18 },
      ] as const,
      seed,
    );

    const easyAns = isHcf ? gcd(easyPair[0], easyPair[1]) : lcm(easyPair[0], easyPair[1]);
    const easyTrap = isHcf ? lcm(easyPair[0], easyPair[1]) : gcd(easyPair[0], easyPair[1]);
    const medAns = isHcf ? gcd(medPair[0], medPair[1]) : lcm(medPair[0], medPair[1]);
    const medTrap = isHcf ? lcm(medPair[0], medPair[1]) : gcd(medPair[0], medPair[1]);
    const hardAns = isHcf
      ? gcd(gcd(hardTriple[0], hardTriple[1]), hardTriple[2])
      : lcm(lcm(hardTriple[0], hardTriple[1]), hardTriple[2]);
    const hardTrap = isHcf
      ? lcm(lcm(hardTriple[0], hardTriple[1]), hardTriple[2])
      : gcd(gcd(hardTriple[0], hardTriple[1]), hardTriple[2]);

    const label = isHcf ? "HCF" : "LCM";
    const oppLabel = isHcf ? "LCM" : "HCF";

    return {
      grade_level: dna.gradeLevel,
      topic: "LCM & HCF",
      misconception_slug: params.misconceptionSlug ?? "confuses_lcm_hcf",
      misconception_label: params.misconceptionLabel ?? "Confuses LCM/HCF",
      dna,
      questions: [
        {
          level_order: 1,
          difficulty: "easy",
          title: loc(
            lang,
            `Warmup: Guided ${label} Builder`,
            `आसान शुरुआत: चरणबद्ध ${label}`,
            `सोपी सुरुवात: टप्प्याटप्प्याने ${label}`,
          ),
          problem_prompt: loc(
            lang,
            `Find the $\\text{${label}}$ of $${easyPair[0]}$ and $${easyPair[1]}$.`,
            `$${easyPair[0]}$ और $${easyPair[1]}$ का $\\text{${label}}$ ज्ञात कीजिए।`,
            `$${easyPair[0]}$ आणि $${easyPair[1]}$ चा $\\text{${label}}$ काढा.`,
          ),
          why_similar: `Mirrors your exact ${label} question using smaller numbers so you can check every factor by hand.`,
          hint: isHcf
            ? `List the factors that divide BOTH $${easyPair[0]}$ and $${easyPair[1]}$ cleanly—pick the LARGEST one.`
            : `List multiples of $${easyPair[1]}$ ($${easyPair[1]}, ${easyPair[1] * 2}, ${easyPair[1] * 3}\\dots$) until you hit the first multiple of $${easyPair[0]}$.`,
          scaffold_steps: [
            {
              step_number: 1,
              prompt: `First, what is the largest factor shared by BOTH $${easyPair[0]}$ and $${easyPair[1]}$ (the $\\text{HCF}$)?`,
              placeholder: "e.g., 3",
              expected_answer: String(gcd(easyPair[0], easyPair[1])),
              answer_type: "rational",
              hint: `Check which numbers divide both $${easyPair[0]}$ and $${easyPair[1]}$ with zero remainder.`,
            },
            {
              step_number: 2,
              prompt: isHcf
                ? `Great! Confirm the final $\\text{HCF}(${easyPair[0]}, ${easyPair[1]})$:`
                : `Now compute $\\text{LCM} = \\frac{${easyPair[0]} \\times ${easyPair[1]}}{\\text{HCF}}$:`,
              placeholder: "Final answer",
              expected_answer: String(easyAns),
              answer_type: "rational",
              hint: isHcf
                ? "The HCF is the largest common divisor you just found!"
                : `Multiply $${easyPair[0]} \\times ${easyPair[1]} = ${easyPair[0] * easyPair[1]}$ and divide by $${gcd(easyPair[0], easyPair[1])}$.`,
            },
          ],
          trap_answers: [
            {
              wrong_answer: String(easyTrap),
              answer_type: "rational",
              diagnosis: `Trap Caught! $${easyTrap}$ is the **${oppLabel}**, not the **${label}**! Remember: HCF divides into both numbers (smaller), while LCM is a multiple of both (larger).`,
              misconception_slug: "confuses_lcm_hcf",
            },
          ],
          step_by_step_solution: isHcf
            ? `Common divisors of $${easyPair[0]}$ and $${easyPair[1]}$ peak at $${easyAns}$. So $\\text{HCF}(${easyPair[0]}, ${easyPair[1]}) = ${easyAns}$.`
            : `$\\text{HCF}(${easyPair[0]}, ${easyPair[1]}) = ${gcd(easyPair[0], easyPair[1])}$, so $\\text{LCM} = \\frac{${easyPair[0]} \\times ${easyPair[1]}}{${gcd(easyPair[0], easyPair[1])}} = ${easyAns}$.`,
          canonical_answer: String(easyAns),
          answer_type: "rational",
        },
        {
          level_order: 2,
          difficulty: "medium",
          title: loc(lang, `Direct Transfer: 2-Digit ${label}`, `मध्यम: दो-अंकीय ${label}`, `मध्यम: दोन-अंकी ${label}`),
          problem_prompt: loc(
            lang,
            `Find the $\\text{${label}}$ of $${medPair[0]}$ and $${medPair[1]}$ using prime factorisation.`,
            `अभाज्य गुणनखंड से $${medPair[0]}$ और $${medPair[1]}$ का $\\text{${label}}$ निकालिए।`,
            `मूळ अवयव पद्धतीने $${medPair[0]}$ आणि $${medPair[1]}$ चा $\\text{${label}}$ काढा.`,
          ),
          why_similar: `Direct NCERT twin of your ${label} question with fresh 2-digit numbers.`,
          hint: isHcf
            ? `Take only the **common** prime factors with their **smallest** powers.`
            : `Take **every** prime factor with its **highest** power across $${medPair[0]}$ and $${medPair[1]}$.`,
          scaffold_steps: [
            {
              step_number: 1,
              prompt: `What is $\\text{HCF}(${medPair[0]}, ${medPair[1]})$?`,
              placeholder: "Common factor product",
              expected_answer: String(gcd(medPair[0], medPair[1])),
              answer_type: "rational",
              hint: `Find the largest number dividing both $${medPair[0]}$ and $${medPair[1]}$.`,
            },
          ],
          trap_answers: [
            {
              wrong_answer: String(medTrap),
              answer_type: "rational",
              diagnosis: `Trap Caught! $${medTrap}$ is the **${oppLabel}** of $${medPair[0]}$ and $${medPair[1]}$. Check whether the question asks for HCF (common divisor) or LCM (common multiple)!`,
              misconception_slug: "confuses_lcm_hcf",
            },
            ...(!isHcf
              ? [
                  {
                    wrong_answer: String(medPair[0] * medPair[1]),
                    answer_type: "rational" as const,
                    diagnosis: `Trap Caught! $${medPair[0]} \\times ${medPair[1]} = ${medPair[0] * medPair[1]}$ is a common multiple, NOT the *least* common multiple because they share factor $${gcd(medPair[0], medPair[1])}$.`,
                    misconception_slug: "multiplies_without_common_factors",
                  },
                ]
              : []),
          ],
          step_by_step_solution: isHcf
            ? `The shared prime factors of $${medPair[0]}$ and $${medPair[1]}$ multiply to $\\text{HCF} = ${medAns}$.`
            : `$\\text{HCF} = ${gcd(medPair[0], medPair[1])}$, therefore $\\text{LCM} = \\frac{${medPair[0]} \\times ${medPair[1]}}{${gcd(medPair[0], medPair[1])}} = ${medAns}$.`,
          canonical_answer: String(medAns),
          answer_type: "rational",
        },
        {
          level_order: 3,
          difficulty: "hard",
          title: loc(
            lang,
            isHcf ? "Exam Word Problem: Equal Ribbon Cuts" : "Exam Word Problem: Three Bells",
            isHcf ? "कठिन: समान लंबाई के टुकड़े" : "कठिन: तीन घंटियों का सवाल",
            isHcf ? "कठीण: समान लांबीचे तुकडे" : "कठीण: तीन घंटांचा प्रश्न",
          ),
          problem_prompt: isHcf
            ? `Three ribbons have lengths $${hardTriple[0]}\\text{ cm}$, $${hardTriple[1]}\\text{ cm}$, and $${hardTriple[2]}\\text{ cm}$. What is the **maximum possible equal length** (in cm) into which all three can be cut with zero waste?`
            : `Three school bells ring together at 8:00 AM and then every $${hardTriple[0]}$, $${hardTriple[1]}$, and $${hardTriple[2]}$ minutes. After how many minutes will all three ring together again?`,
          why_similar: `NCERT board word problem applying 3-number ${label} to a real-world scenario.`,
          hint: isHcf
            ? `Find $\\text{HCF}(${hardTriple[0]}, ${hardTriple[1]})$ first, then take its HCF with $${hardTriple[2]}$.`
            : `Find $\\text{LCM}(${hardTriple[0]}, ${hardTriple[1]})$ first, then take its LCM with $${hardTriple[2]}$.`,
          scaffold_steps: [],
          trap_answers: [
            {
              wrong_answer: String(hardTrap),
              answer_type: "rational",
              diagnosis: `Trap Caught! You computed the **${oppLabel}** ($${hardTrap}$) instead of the **${label}** required by this word problem!`,
              misconception_slug: "confuses_lcm_hcf",
            },
          ],
          step_by_step_solution: `Computing 3-number $\\text{${label}}(${hardTriple[0]}, ${hardTriple[1]}, ${hardTriple[2]}) = ${hardAns}$.`,
          canonical_answer: String(hardAns),
          answer_type: "rational",
        },
        {
          level_order: 4,
          difficulty: "boss",
          title: "BOSS HOTS: Reverse Product Identity",
          problem_prompt: `The $\\text{LCM}$ of two numbers is $${bossTuple.lcmVal}$ and their $\\text{HCF}$ is $${bossTuple.hcfVal}$. If one of the numbers is $${bossTuple.a}$, find the **other number**.`,
          why_similar: "CBSE HOTS twist combining LCM & HCF through the master identity $\\text{LCM} \\times \\text{HCF} = a \\times b$.",
          hint: `Use $\\text{Other number} = \\frac{\\text{LCM} \\times \\text{HCF}}{${bossTuple.a}}$.`,
          scaffold_steps: [],
          trap_answers: [
            {
              wrong_answer: String(bossTuple.lcmVal / bossTuple.hcfVal),
              answer_type: "rational",
              diagnosis: "Trap Caught! Remember the identity multiplies $\\text{LCM} \\times \\text{HCF}$ first, then divides by the known number.",
              misconception_slug: "confuses_lcm_hcf",
            },
          ],
          step_by_step_solution: `$b = \\frac{${bossTuple.lcmVal} \\times ${bossTuple.hcfVal}}{${bossTuple.a}} = \\frac{${bossTuple.lcmVal * bossTuple.hcfVal}}{${bossTuple.a}} = ${bossTuple.b}$.`,
          canonical_answer: String(bossTuple.b),
          answer_type: "rational",
        },
      ],
    };
  }

  // =========================================================================
  // 2. FRACTIONS (Strictly mirrors +, -, *, ÷!)
  // =========================================================================
  if (dna.family === "fractions") {
    const sub = dna.subtype; // "add" | "subtract" | "multiply" | "divide"

    if (sub === "subtract") {
      const e = pick(
        [
          [3, 4, 1, 8],
          [5, 6, 1, 3],
          [7, 10, 1, 5],
          [5, 8, 1, 4],
        ] as const,
        seed,
      );
      const m = pick(
        [
          [5, 6, 1, 4],
          [3, 4, 2, 5],
          [4, 5, 1, 3],
          [5, 7, 1, 2],
        ] as const,
        seed,
      );
      const h = pick(
        [
          [2, 1, 4, 5, 6], // 2 1/4 - 5/6
          [1, 3, 5, 3, 4], // 1 3/5 - 3/4
          [2, 1, 3, 3, 4], // 2 1/3 - 3/4
          [1, 5, 6, 7, 8], // 1 5/6 - 7/8
        ] as const,
        seed,
      );

      const eLcd = lcm(e[1], e[3]);
      const eNum = e[0] * (eLcd / e[1]) - e[2] * (eLcd / e[3]);
      const eAns = simplifyFrac(eNum, eLcd);

      const mLcd = lcm(m[1], m[3]);
      const mNum = m[0] * (mLcd / m[1]) - m[2] * (mLcd / m[3]);
      const mAns = simplifyFrac(mNum, mLcd);
      const mTrapDen = Math.abs(m[1] - m[3]) || 1;
      const mTrapAns = simplifyFrac(Math.abs(m[0] - m[2]), mTrapDen);

      const hImp = h[0] * h[2] + h[1];
      const hLcd = lcm(h[2], h[4]);
      const hNum = hImp * (hLcd / h[2]) - h[3] * (hLcd / h[4]);
      const hAns = simplifyFrac(hNum, hLcd);

      return {
        grade_level: dna.gradeLevel,
        topic: "Fractions",
        misconception_slug: params.misconceptionSlug ?? "adds_bottoms",
        misconception_label: params.misconceptionLabel ?? "Subtracts bottoms",
        dna,
        questions: [
          {
            level_order: 1,
            difficulty: "easy",
            title: loc(lang, "Warmup: Friendly Denominator Subtraction", "आसान: समान हर घटाव", "सोपे: समछेद वजाबाकी"),
            problem_prompt: loc(
              lang,
              `Subtract $\\frac{${e[0]}}{${e[1]}} - \\frac{${e[2]}}{${e[3]}}$.`,
              `घटाइए: $\\frac{${e[0]}}{${e[1]}} - \\frac{${e[2]}}{${e[3]}}$`,
              `वजाबाकी करा: $\\frac{${e[0]}}{${e[1]}} - \\frac{${e[2]}}{${e[3]}}$`,
            ),
            why_similar: "Mirrors your exact **fraction subtraction (`−`)** with one denominator already a multiple of the other.",
            hint: `Convert both fractions to denominator $${eLcd}$, then subtract ONLY the numerators.`,
            scaffold_steps: [
              {
                step_number: 1,
                prompt: `What is the common denominator $\\text{LCM}(${e[1]}, ${e[3]})$?`,
                placeholder: "Common denominator",
                expected_answer: String(eLcd),
                answer_type: "rational",
                hint: `Check the larger denominator: is $${Math.max(e[1], e[3])}$ divisible by $${Math.min(e[1], e[3])}$?`,
              },
              {
                step_number: 2,
                prompt: `Now subtract the scaled numerators over $${eLcd}$:`,
                placeholder: "e.g., 5/8",
                expected_answer: eAns,
                answer_type: "rational",
                hint: `Subtract $${e[0] * (eLcd / e[1])} - ${e[2] * (eLcd / e[3])}$ over $${eLcd}$.`,
              },
            ],
            trap_answers: [
              {
                wrong_answer: simplifyFrac(Math.abs(e[0] - e[2]), Math.abs(e[1] - e[3]) || 1),
                answer_type: "rational",
                diagnosis: `Trap Caught! You subtracted the denominators ($${e[1]} - ${e[3]}$)—always convert to a common denominator ($${eLcd}$) first!`,
                misconception_slug: "adds_bottoms",
              },
            ],
            step_by_step_solution: `Using common denominator $${eLcd}$: $\\frac{${e[0] * (eLcd / e[1])} - ${e[2] * (eLcd / e[3])}}{${eLcd}} = ${eAns}$.`,
            canonical_answer: eAns,
            answer_type: "rational",
          },
          {
            level_order: 2,
            difficulty: "medium",
            title: "Direct Transfer: Unlike-Denominator Subtraction",
            problem_prompt: `Evaluate $\\frac{${m[0]}}{${m[1]}} - \\frac{${m[2]}}{${m[3]}}$ as an exact fraction.`,
            why_similar: "Exact structural twin of your subtraction problem requiring LCD scaling on both fractions.",
            hint: `Find $\\text{LCM}(${m[1]}, ${m[3]}) = ${mLcd}$ and scale both numerators before subtracting.`,
            scaffold_steps: [
              {
                step_number: 1,
                prompt: `What is $\\text{LCM}(${m[1]}, ${m[3]})$?`,
                placeholder: "LCD",
                expected_answer: String(mLcd),
                answer_type: "rational",
                hint: `Find the smallest multiple shared by $${m[1]}$ and $${m[3]}$.`,
              },
            ],
            trap_answers: [
              {
                wrong_answer: mTrapAns,
                answer_type: "rational",
                diagnosis: `Trap Caught! Subtracting tops and bottoms directly ($\\frac{${m[0]}-${m[2]}}{${m[1]}-${m[3]}}$) breaks slice sizes—convert both to denominator $${mLcd}$ first!`,
                misconception_slug: "adds_bottoms",
              },
            ],
            step_by_step_solution: `$\\frac{${m[0] * (mLcd / m[1])}}{${mLcd}} - \\frac{${m[2] * (mLcd / m[3])}}{${mLcd}} = ${mAns}$.`,
            canonical_answer: mAns,
            answer_type: "rational",
          },
          {
            level_order: 3,
            difficulty: "hard",
            title: "Exam Challenge: Mixed Number Subtraction",
            problem_prompt: `Compute $${h[0]}\\frac{${h[1]}}{${h[2]}} - \\frac{${h[3]}}{${h[4]}}$.`,
            why_similar: "Multi-step NCERT exam challenge combining improper-fraction conversion with unlike subtraction.",
            hint: `Convert $${h[0]}\\frac{${h[1]}}{${h[2]}}$ to $\\frac{${hImp}}{${h[2]}}$, then use LCD $${hLcd}$.`,
            scaffold_steps: [],
            trap_answers: [],
            step_by_step_solution: `$\\frac{${hImp}}{${h[2]}} - \\frac{${h[3]}}{${h[4]}} = \\frac{${hImp * (hLcd / h[2])} - ${h[3] * (hLcd / h[4])}}{${hLcd}} = ${hAns}$.`,
            canonical_answer: hAns,
            answer_type: "rational",
          },
          {
            level_order: 4,
            difficulty: "boss",
            title: "BOSS HOTS: Reverse Missing Fraction",
            problem_prompt: `What fraction must be **subtracted** from $\\frac{${m[0]}}{${m[1]}}$ to get $\\frac{${m[2]}}{${m[3]}}$?`,
            why_similar: "CBSE HOTS word framing testing inverse thinking on fraction subtraction.",
            hint: `If $\\frac{${m[0]}}{${m[1]}} - x = \\frac{${m[2]}}{${m[3]}}$, then $x = \\frac{${m[0]}}{${m[1]}} - \\frac{${m[2]}}{${m[3]}}$.`,
            scaffold_steps: [],
            trap_answers: [
              {
                wrong_answer: simplifyFrac(m[0] * (mLcd / m[1]) + m[2] * (mLcd / m[3]), mLcd),
                answer_type: "rational",
                diagnosis: "Trap Caught! You added the two fractions instead of finding their difference.",
                misconception_slug: "adds_bottoms",
              },
            ],
            step_by_step_solution: `$x = \\frac{${m[0]}}{${m[1]}} - \\frac{${m[2]}}{${m[3]}} = ${mAns}$.`,
            canonical_answer: mAns,
            answer_type: "rational",
          },
        ],
      };
    }

    if (sub === "divide") {
      const e = pick([[1, 2, 1, 4], [2, 3, 1, 3], [3, 4, 1, 2]] as const, seed);
      const m = pick([[2, 3, 1, 4], [3, 5, 2, 3], [4, 7, 2, 5]] as const, seed);
      const h = pick([[1, 1, 2, 3, 4], [2, 1, 4, 3, 8], [1, 2, 3, 5, 6]] as const, seed);
      const eAns = simplifyFrac(e[0] * e[3], e[1] * e[2]);
      const mAns = simplifyFrac(m[0] * m[3], m[1] * m[2]);
      const mTrap = simplifyFrac(m[1] * m[2], m[0] * m[3]); // flipped dividend!
      const hImp = h[0] * h[2] + h[1];
      const hAns = simplifyFrac(hImp * h[4], h[2] * h[3]);

      return {
        grade_level: dna.gradeLevel,
        topic: "Fractions",
        misconception_slug: params.misconceptionSlug ?? "flips_dividend_fraction",
        misconception_label: params.misconceptionLabel ?? "Flips first fraction",
        dna,
        questions: [
          {
            level_order: 1,
            difficulty: "easy",
            title: "Warmup: Keep-Change-Flip",
            problem_prompt: `Evaluate $\\frac{${e[0]}}{${e[1]}} \\div \\frac{${e[2]}}{${e[3]}}$.`,
            why_similar: "Mirrors your exact fraction division (`÷`) with simple whole-number quotients.",
            hint: `Keep $\\frac{${e[0]}}{${e[1]}}$, change $\\div$ to $\\times$, and flip ONLY the second fraction to $\\frac{${e[3]}}{${e[2]}}$.`,
            scaffold_steps: [
              {
                step_number: 1,
                prompt: `What is the reciprocal of the divisor $\\frac{${e[2]}}{${e[3]}}$?`,
                placeholder: "Reciprocal",
                expected_answer: simplifyFrac(e[3], e[2]),
                answer_type: "rational",
                hint: "Swap the numerator and denominator of the SECOND fraction only.",
              },
              {
                step_number: 2,
                prompt: `Multiply $\\frac{${e[0]}}{${e[1]}} \\times \\frac{${e[3]}}{${e[2]}}$:`,
                placeholder: "Final answer",
                expected_answer: eAns,
                answer_type: "rational",
                hint: "Multiply tops together and bottoms together, then simplify.",
              },
            ],
            trap_answers: [
              {
                wrong_answer: simplifyFrac(e[1] * e[2], e[0] * e[3]),
                answer_type: "rational",
                diagnosis: "Trap Caught! You flipped the FIRST fraction instead of taking the reciprocal of the divisor!",
                misconception_slug: "flips_dividend_fraction",
              },
            ],
            step_by_step_solution: `$\\frac{${e[0]}}{${e[1]}} \\times \\frac{${e[3]}}{${e[2]}} = ${eAns}$.`,
            canonical_answer: eAns,
            answer_type: "rational",
          },
          {
            level_order: 2,
            difficulty: "medium",
            title: "Direct Transfer: Reciprocal Division",
            problem_prompt: `Compute $\\frac{${m[0]}}{${m[1]}} \\div \\frac{${m[2]}}{${m[3]}}$.`,
            why_similar: "Direct transfer of fraction division with fresh co-prime numbers.",
            hint: `Multiply $\\frac{${m[0]}}{${m[1]}} \\times \\frac{${m[3]}}{${m[2]}}$.`,
            scaffold_steps: [],
            trap_answers: [
              {
                wrong_answer: mTrap,
                answer_type: "rational",
                diagnosis: "Trap Caught! You inverted the dividend instead of the divisor—always keep the first fraction unchanged!",
                misconception_slug: "flips_dividend_fraction",
              },
            ],
            step_by_step_solution: `$\\frac{${m[0]}}{${m[1]}} \\times \\frac{${m[3]}}{${m[2]}} = ${mAns}$.`,
            canonical_answer: mAns,
            answer_type: "rational",
          },
          {
            level_order: 3,
            difficulty: "hard",
            title: "Exam Challenge: Mixed Number Division",
            problem_prompt: `Evaluate $${h[0]}\\frac{${h[1]}}{${h[2]}} \\div \\frac{${h[3]}}{${h[4]}}$.`,
            why_similar: "Combines mixed-number conversion with reciprocal multiplication.",
            hint: `Convert $${h[0]}\\frac{${h[1]}}{${h[2]}}$ to $\\frac{${hImp}}{${h[2]}}$, then multiply by $\\frac{${h[4]}}{${h[3]}}$.`,
            scaffold_steps: [],
            trap_answers: [],
            step_by_step_solution: `$\\frac{${hImp}}{${h[2]}} \\times \\frac{${h[4]}}{${h[3]}} = ${hAns}$.`,
            canonical_answer: hAns,
            answer_type: "rational",
          },
          {
            level_order: 4,
            difficulty: "boss",
            title: "BOSS HOTS: Ribbon Pieces Word Problem",
            problem_prompt: `How many pieces of ribbon, each $\\frac{${h[3]}}{${h[4]}}\\text{ m}$ long, can be cut from a roll of length $${h[0]}\\frac{${h[1]}}{${h[2]}}\\text{ m}$?`,
            why_similar: "Applies fraction division to real-world measurement.",
            hint: `Divide total length ($\\frac{${hImp}}{${h[2]}}$) by one piece length ($\\frac{${h[3]}}{${h[4]}}$).`,
            scaffold_steps: [],
            trap_answers: [],
            step_by_step_solution: `$\\frac{${hImp}}{${h[2]}} \\div \\frac{${h[3]}}{${h[4]}} = ${hAns}$ pieces.`,
            canonical_answer: hAns,
            answer_type: "rational",
          },
        ],
      };
    }

    // Default Fraction Addition (+)
    const easyF = pick(
      [
        [1, 2, 1, 4],
        [1, 3, 1, 6],
        [2, 5, 1, 10],
        [1, 4, 3, 8],
      ] as const,
      seed,
    );
    const medF = pick(
      [
        [1, 4, 2, 3],
        [2, 5, 1, 4],
        [3, 5, 1, 2],
        [2, 3, 1, 5],
      ] as const,
      seed,
    );
    const hardF = pick(
      [
        [1, 1, 2, 2, 3],
        [1, 1, 3, 3, 4],
        [2, 1, 4, 1, 6],
        [1, 2, 5, 1, 3],
      ] as const,
      seed,
    );

    const eLcd = lcm(easyF[1], easyF[3]);
    const eAns = simplifyFrac(easyF[0] * (eLcd / easyF[1]) + easyF[2] * (eLcd / easyF[3]), eLcd);
    const mLcd = lcm(medF[1], medF[3]);
    const mAns = simplifyFrac(medF[0] * (mLcd / medF[1]) + medF[2] * (mLcd / medF[3]), mLcd);
    const hImp = hardF[0] * hardF[2] + hardF[1];
    const hLcd = lcm(hardF[2], hardF[4]);
    const hAns = simplifyFrac(hImp * (hLcd / hardF[2]) + hardF[3] * (hLcd / hardF[4]), hLcd);

    return {
      grade_level: dna.gradeLevel,
      topic: "Fractions",
      misconception_slug: params.misconceptionSlug ?? "adds_bottoms",
      misconception_label: params.misconceptionLabel ?? "Adds bottoms",
      dna,
      questions: [
        {
          level_order: 1,
          difficulty: "easy",
          title: loc(lang, "Warmup: Friendly Denominator", "आसान: समान हर बनाना", "सोपे: समछेद बेरीज"),
          problem_prompt: loc(
            lang,
            `Add $\\frac{${easyF[0]}}{${easyF[1]}} + \\frac{${easyF[2]}}{${easyF[3]}}$.`,
            `जोड़िए: $\\frac{${easyF[0]}}{${easyF[1]}} + \\frac{${easyF[2]}}{${easyF[3]}}$`,
            `बेरीज करा: $\\frac{${easyF[0]}}{${easyF[1]}} + \\frac{${easyF[2]}}{${easyF[3]}}$`,
          ),
          why_similar: "Only one fraction needs scaling so you lock in common denominators without adding bottoms.",
          hint: `Rewrite $\\frac{${easyF[0]}}{${easyF[1]}}$ over denominator $${eLcd}$, then add numerators.`,
          scaffold_steps: [
            {
              step_number: 1,
              prompt: `What is the common denominator for $${easyF[1]}$ and $${easyF[3]}$?`,
              placeholder: "Common denominator",
              expected_answer: String(eLcd),
              answer_type: "rational",
              hint: `Notice $${eLcd}$ is a multiple of both $${easyF[1]}$ and $${easyF[3]}$.`,
            },
            {
              step_number: 2,
              prompt: `Now add the scaled numerators over $${eLcd}$:`,
              placeholder: "e.g., 3/4",
              expected_answer: eAns,
              answer_type: "rational",
              hint: `Add $${easyF[0] * (eLcd / easyF[1])} + ${easyF[2] * (eLcd / easyF[3])}$ over $${eLcd}$.`,
            },
          ],
          trap_answers: [
            {
              wrong_answer: simplifyFrac(easyF[0] + easyF[2], easyF[1] + easyF[3]),
              answer_type: "rational",
              diagnosis: `Trap Caught! You added both tops and bottoms ($\\frac{${easyF[0]}+${easyF[2]}}{${easyF[1]}+${easyF[3]}}$)—remember denominator tells slice size, so convert to $${eLcd}$ first!`,
              misconception_slug: "adds_bottoms",
            },
          ],
          step_by_step_solution: `Scale $\\frac{${easyF[0]}}{${easyF[1]}} = \\frac{${easyF[0] * (eLcd / easyF[1])}}{${eLcd}}$, then add $\\frac{${easyF[2] * (eLcd / easyF[3])}}{${eLcd}}$ to get $${eAns}$.`,
          canonical_answer: eAns,
          answer_type: "rational",
        },
        {
          level_order: 2,
          difficulty: "medium",
          title: loc(lang, "Direct Transfer: Co-Prime Denominators", "मध्यम: अलग-अलग हर", "मध्यम: भिन्न छेद बेरीज"),
          problem_prompt: loc(
            lang,
            `Evaluate $\\frac{${medF[0]}}{${medF[1]}} + \\frac{${medF[2]}}{${medF[3]}}$ as an exact fraction.`,
            `हल कीजिए: $\\frac{${medF[0]}}{${medF[1]}} + \\frac{${medF[2]}}{${medF[3]}}$`,
            `सोडवा: $\\frac{${medF[0]}}{${medF[1]}} + \\frac{${medF[2]}}{${medF[3]}}$`,
          ),
          why_similar: "Direct structural twin of your fraction addition with co-prime denominators.",
          hint: `Use common denominator $${mLcd}$ and scale BOTH numerators.`,
          scaffold_steps: [
            {
              step_number: 1,
              prompt: `What is $\\text{LCM}(${medF[1]}, ${medF[3]})$?`,
              placeholder: "LCD",
              expected_answer: String(mLcd),
              answer_type: "rational",
              hint: `Since $${medF[1]}$ and $${medF[3]}$ share no factor, multiply them!`,
            },
          ],
          trap_answers: [
            {
              wrong_answer: simplifyFrac(medF[0] + medF[2], medF[1] + medF[3]),
              answer_type: "rational",
              diagnosis: `Trap Caught! Adding denominators directly gave $\\frac{${medF[0] + medF[2]}}{${medF[1] + medF[3]}}$—convert both fractions to denominator $${mLcd}$ first!`,
              misconception_slug: "adds_bottoms",
            },
            {
              wrong_answer: simplifyFrac(medF[0] + medF[2], mLcd),
              answer_type: "rational",
              diagnosis: `Trap Caught! Great job finding LCD $${mLcd}$, but you forgot to scale the numerators before adding them!`,
              misconception_slug: "unscaled_numerator",
            },
          ],
          step_by_step_solution: `$\\frac{${medF[0] * (mLcd / medF[1])} + ${medF[2] * (mLcd / medF[3])}}{${mLcd}} = ${mAns}$.`,
          canonical_answer: mAns,
          answer_type: "rational",
        },
        {
          level_order: 3,
          difficulty: "hard",
          title: loc(lang, "Exam Challenge: Mixed Number + Unlike Fraction", "कठिन: मिश्र भिन्न जोड़", "कठीण: पूर्णांकयुक्त अपूर्णांक"),
          problem_prompt: loc(
            lang,
            `Compute $${hardF[0]}\\frac{${hardF[1]}}{${hardF[2]}} + \\frac{${hardF[3]}}{${hardF[4]}}$.`,
            `मान ज्ञात कीजिए: $${hardF[0]}\\frac{${hardF[1]}}{${hardF[2]}} + \\frac{${hardF[3]}}{${hardF[4]}}$`,
            `किंमत काढा: $${hardF[0]}\\frac{${hardF[1]}}{${hardF[2]}} + \\frac{${hardF[3]}}{${hardF[4]}}$`,
          ),
          why_similar: "Combines mixed-to-improper conversion with unlike-denominator addition.",
          hint: `Rewrite $${hardF[0]}\\frac{${hardF[1]}}{${hardF[2]}}$ as $\\frac{${hImp}}{${hardF[2]}}$, then use common denominator $${hLcd}$.`,
          scaffold_steps: [],
          trap_answers: [],
          step_by_step_solution: `$\\frac{${hImp}}{${hardF[2]}} + \\frac{${hardF[3]}}{${hardF[4]}} = ${hAns}$.`,
          canonical_answer: hAns,
          answer_type: "rational",
        },
        {
          level_order: 4,
          difficulty: "boss",
          title: "BOSS HOTS: Three-Fraction Pizza Partition",
          problem_prompt: `Aarav eats $\\frac{1}{4}$ of a cake, Meera eats $\\frac{1}{3}$, and Kabir eats $\\frac{1}{6}$. What **total fraction** of the cake did they eat together?`,
          why_similar: "3-term unlike-denominator word problem testing full NCERT Class 7 mastery.",
          hint: "Convert all three fractions to twelfths ($/12$) and add the numerators.",
          scaffold_steps: [],
          trap_answers: [
            {
              wrong_answer: "3/13",
              answer_type: "rational",
              diagnosis: "Trap Caught! You added the three bottoms ($4 + 3 + 6 = 13$)—convert all three to $/12$ instead!",
              misconception_slug: "adds_bottoms",
            },
          ],
          step_by_step_solution: `$\\frac{3}{12} + \\frac{4}{12} + \\frac{2}{12} = \\frac{9}{12} = \\frac{3}{4}$.`,
          canonical_answer: "3/4",
          answer_type: "rational",
        },
      ],
    };
  }

  // =========================================================================
  // 3. LINEAR EQUATIONS (Preserves exact variable & sign!)
  // =========================================================================
  if (dna.family === "linear_equations") {
    const v = dna.variable;
    const isMinus = dna.operator === "-";
    const op = isMinus ? "-" : "+";
    const e = pick(
      [
        { a: 1, b: 6, x: 9 },
        { a: 1, b: 8, x: 11 },
        { a: 1, b: 5, x: 12 },
        { a: 1, b: 7, x: 10 },
      ] as const,
      seed,
    );
    const m = pick(
      [
        { a: 4, b: 9, x: 6 },
        { a: 3, b: 5, x: 7 },
        { a: 5, b: 8, x: 4 },
        { a: 4, b: 7, x: 5 },
      ] as const,
      seed,
    );
    const h = pick(
      [
        { a: 3, k: 2, b: 2, x: 5 },
        { a: 4, k: 1, b: 2, x: 6 },
        { a: 5, k: 2, b: 3, x: 4 },
      ] as const,
      seed,
    );

    const eRhs = isMinus ? e.x - e.b : e.x + e.b;
    const mRhs = isMinus ? m.a * m.x - m.b : m.a * m.x + m.b;
    const mTrapNum = isMinus ? mRhs - m.b : mRhs + m.b;
    const hConst = h.a * (isMinus ? h.x - h.k : h.x + h.k) - h.b * h.x;

    return {
      grade_level: dna.gradeLevel,
      topic: "Linear Equations",
      misconception_slug: params.misconceptionSlug ?? "sign_flip_on_transpose",
      misconception_label: params.misconceptionLabel ?? "Sign flip on transpose",
      dna,
      questions: [
        {
          level_order: 1,
          difficulty: "easy",
          title: "Warmup: Single-Step Balance",
          problem_prompt: `Solve for $${v}$: $${v} ${op} ${e.b} = ${eRhs}$`,
          why_similar: `Mirrors your exact variable $${v}$ and sign \`${op}\` in a single balance step.`,
          hint: isMinus
            ? `Add $${e.b}$ to BOTH sides to cancel $-${e.b}$.`
            : `Subtract $${e.b}$ from BOTH sides to cancel $+${e.b}$.`,
          scaffold_steps: [
            {
              step_number: 1,
              prompt: isMinus
                ? `To isolate $${v}$, what do we get when we add $${e.b}$ to $${eRhs}$?`
                : `To isolate $${v}$, what do we get when we subtract $${e.b}$ from $${eRhs}$?`,
              placeholder: `Value of ${v}`,
              expected_answer: String(e.x),
              answer_type: "rational",
              hint: isMinus ? `Compute $${eRhs} + ${e.b}$.` : `Compute $${eRhs} - ${e.b}$.`,
            },
            {
              step_number: 2,
              prompt: `Plug $${v} = ${e.x}$ back into the left side $${v} ${op} ${e.b}$ to verify it equals:`,
              placeholder: "Check LHS",
              expected_answer: String(eRhs),
              answer_type: "rational",
              hint: `Evaluate $${e.x} ${op} ${e.b}$.`,
            },
          ],
          trap_answers: [
            {
              wrong_answer: String(isMinus ? eRhs - e.b : eRhs + e.b),
              answer_type: "rational",
              diagnosis: `Trap Caught! Moving $${op}${e.b}$ across $=$ requires the **opposite** sign (${isMinus ? "+" : "−"}${e.b})!`,
              misconception_slug: "sign_flip_on_transpose",
            },
          ],
          step_by_step_solution: `$${v} = ${eRhs} ${isMinus ? "+" : "-"} ${e.b} = ${e.x}$.`,
          canonical_answer: String(e.x),
          answer_type: "rational",
        },
        {
          level_order: 2,
          difficulty: "medium",
          title: "Direct Transfer: Two-Step Transpose",
          problem_prompt: `Solve for $${v}$: $${m.a}${v} ${op} ${m.b} = ${mRhs}$`,
          why_similar: `Direct twin of your linear equation using variable $${v}$ and operator \`${op}\`.`,
          hint: `First ${isMinus ? "add" : "subtract"} $${m.b}$ on both sides, then divide by $${m.a}$.`,
          scaffold_steps: [
            {
              step_number: 1,
              prompt: `After transposing $${op}${m.b}$, what does $${m.a}${v}$ equal?`,
              placeholder: `Value of ${m.a}${v}`,
              expected_answer: String(m.a * m.x),
              answer_type: "rational",
              hint: `Compute $${mRhs} ${isMinus ? "+" : "-"} ${m.b}$.`,
            },
          ],
          trap_answers: [
            {
              wrong_answer: simplifyFrac(mTrapNum, m.a),
              answer_type: "rational",
              diagnosis: `Trap Caught! You kept the same sign when moving $${op}${m.b}$ across $=$ instead of flipping it to ${isMinus ? "+" : "−"}${m.b}!`,
              misconception_slug: "sign_flip_on_transpose",
            },
          ],
          step_by_step_solution: `$${m.a}${v} = ${mRhs} ${isMinus ? "+" : "-"} ${m.b} = ${m.a * m.x} \\implies ${v} = ${m.x}$.`,
          canonical_answer: String(m.x),
          answer_type: "rational",
        },
        {
          level_order: 3,
          difficulty: "hard",
          title: "Exam Challenge: Brackets & Variables on Both Sides",
          problem_prompt: `Solve for $${v}$: $${h.a}(${v} ${op} ${h.k}) = ${h.b}${v} ${hConst >= 0 ? `+ ${hConst}` : `- ${Math.abs(hConst)}`}$`,
          why_similar: "Tests distributive expansion and transposing variable terms across equals.",
          hint: `Expand left side to $${h.a}${v} ${op} ${h.a * h.k}$, then group $${v}$ terms on the left.`,
          scaffold_steps: [],
          trap_answers: [],
          step_by_step_solution: `$${h.a}${v} ${op} ${h.a * h.k} = ${h.b}${v} ${hConst >= 0 ? `+ ${hConst}` : `- ${Math.abs(hConst)}`} \\implies ${h.a - h.b}${v} = ${(h.a - h.b) * h.x} \\implies ${v} = ${h.x}$.`,
          canonical_answer: String(h.x),
          answer_type: "rational",
        },
        {
          level_order: 4,
          difficulty: "boss",
          title: "BOSS HOTS: Number Riddle Equation",
          problem_prompt: `Three times a number decreased by $7$ equals the number increased by $9$. Find the number.`,
          why_similar: "Translates an NCERT word problem into a two-sided linear equation.",
          hint: "Write $3n - 7 = n + 9$, subtract $n$ from both sides, and add $7$ to both sides.",
          scaffold_steps: [],
          trap_answers: [
            {
              wrong_answer: "1",
              answer_type: "rational",
              diagnosis: "Trap Caught! Moving $-7$ to the right turns it into $+7$ ($9 + 7 = 16$), not $9 - 7 = 2$!",
              misconception_slug: "sign_flip_on_transpose",
            },
          ],
          step_by_step_solution: `$3n - 7 = n + 9 \\implies 2n = 16 \\implies n = 8$.`,
          canonical_answer: "8",
          answer_type: "rational",
        },
      ],
    };
  }

  // =========================================================================
  // 4. QUADRATIC EQUATIONS
  // =========================================================================
  if (dna.family === "quadratic_equations") {
    const v = dna.variable;
    const eR = pick([[2, 5], [1, 4], [3, 6], [2, 7]] as const, seed);
    const mR = pick([[3, 4], [4, 5], [2, 6], [3, 7]] as const, seed);
    const hR = pick([[-3, 4], [-4, 4], [-2, 5], [-3, 5]] as const, seed);
    const boss = pick(
      [
        { r1: 3, r2: 5, k: 8, c: 15 },
        { r1: 2, r2: 6, k: 8, c: 12 },
        { r1: 4, r2: 5, k: 9, c: 20 },
      ] as const,
      seed,
    );

    const mSum = mR[0] + mR[1];
    const mProd = mR[0] * mR[1];
    const hB = -(hR[0] + hR[1]);
    const hC = hR[0] * hR[1];
    const hMid =
      hB === 0 ? "" : hB > 0 ? ` + ${hB === 1 ? "" : hB}${v}` : ` - ${Math.abs(hB) === 1 ? "" : Math.abs(hB)}${v}`;

    return {
      grade_level: dna.gradeLevel,
      topic: "Quadratic Equations",
      misconception_slug: params.misconceptionSlug ?? "factor_root_sign_error",
      misconception_label: params.misconceptionLabel ?? "Factor-to-root sign",
      dna,
      questions: [
        {
          level_order: 1,
          difficulty: "easy",
          title: "Warmup: Zero-Product Rule",
          problem_prompt: `Find both roots of $(${v} - ${eR[0]})(${v} - ${eR[1]}) = 0$ (comma-separated).`,
          why_similar: `Isolates converting linear factors into roots for variable $${v}$ without flipping signs.`,
          hint: `Solve $${v} - ${eR[0]} = 0$ and $${v} - ${eR[1]} = 0$ separately.`,
          scaffold_steps: [
            {
              step_number: 1,
              prompt: `What value of $${v}$ makes the first bracket $(${v} - ${eR[0]})$ equal $0$?`,
              placeholder: "First root",
              expected_answer: String(eR[0]),
              answer_type: "rational",
              hint: `Solve $${v} - ${eR[0]} = 0$.`,
            },
            {
              step_number: 2,
              prompt: `What value of $${v}$ makes $(${v} - ${eR[1]}) = 0$?`,
              placeholder: "Second root",
              expected_answer: String(eR[1]),
              answer_type: "rational",
              hint: `Solve $${v} - ${eR[1]} = 0$.`,
            },
          ],
          trap_answers: [
            {
              wrong_answer: `${-eR[0]}, ${-eR[1]}`,
              answer_type: "roots",
              diagnosis: `Trap Caught! Plugging $${v} = -${eR[0]}$ into $(${v} - ${eR[0]})$ gives $-${2 * eR[0]} \\neq 0$—set each factor equal to $0$!`,
              misconception_slug: "factor_root_sign_error",
            },
          ],
          step_by_step_solution: `$${v} - ${eR[0]} = 0 \\implies ${v} = ${eR[0]}$ and $${v} - ${eR[1]} = 0 \\implies ${v} = ${eR[1]}$.`,
          canonical_answer: `${eR[0]}, ${eR[1]}`,
          answer_type: "roots",
        },
        {
          level_order: 2,
          difficulty: "medium",
          title: "Direct Transfer: Split the Middle Term",
          problem_prompt: `Solve $${v}^2 - ${mSum}${v} + ${mProd} = 0$ (comma-separated roots).`,
          why_similar: "Direct Class 10 NCERT trinomial factoring with fresh integer roots.",
          hint: `Find two numbers multiplying to $+${mProd}$ and summing to $-${mSum}$.`,
          scaffold_steps: [],
          trap_answers: [
            {
              wrong_answer: `${-mR[0]}, ${-mR[1]}`,
              answer_type: "roots",
              diagnosis: `Trap Caught! After factoring $(${v} - ${mR[0]})(${v} - ${mR[1]}) = 0$, the roots are POSITIVE ($${mR[0]}, ${mR[1]}$), not negative!`,
              misconception_slug: "factor_root_sign_error",
            },
          ],
          step_by_step_solution: `$(${v} - ${mR[0]})(${v} - ${mR[1]}) = 0 \\implies ${v} = ${mR[0]}, ${mR[1]}$.`,
          canonical_answer: `${mR[0]}, ${mR[1]}`,
          answer_type: "roots",
        },
        {
          level_order: 3,
          difficulty: "hard",
          title: "Exam Challenge: Opposite-Sign Roots",
          problem_prompt: `Find both roots of $${v}^2${hMid} - ${Math.abs(hC)} = 0$ (comma-separated).`,
          why_similar: "Tests watching for negative roots when constant $c < 0$.",
          hint: `Factor into $(${v} + ${Math.abs(hR[0])})(${v} - ${hR[1]}) = 0$.`,
          scaffold_steps: [],
          trap_answers: [
            {
              wrong_answer: String(hR[1]),
              answer_type: "roots",
              diagnosis: `Trap Caught! Don't drop the negative root ($${hR[0]}$)—quadratics have TWO roots!`,
              misconception_slug: "drops_negative_root",
            },
          ],
          step_by_step_solution: `$(${v} + ${Math.abs(hR[0])})(${v} - ${hR[1]}) = 0 \\implies ${v} = ${hR[0]}, ${hR[1]}$.`,
          canonical_answer: `${hR[0]}, ${hR[1]}`,
          answer_type: "roots",
        },
        {
          level_order: 4,
          difficulty: "boss",
          title: "BOSS HOTS: Find Unknown Parameter k",
          problem_prompt: `If $${v} = ${boss.r1}$ is one root of the quadratic equation $${v}^2 - k${v} + ${boss.c} = 0$, find the value of $k$.`,
          why_similar: "Classic CBSE Class 10 Board Exam parameter problem testing root substitution.",
          hint: `Substitute $${v} = ${boss.r1}$ directly into the equation and solve for $k$!`,
          scaffold_steps: [],
          trap_answers: [],
          step_by_step_solution: `$${boss.r1}^2 - ${boss.r1}k + ${boss.c} = 0 \\implies ${boss.r1 * boss.r1 + boss.c} = ${boss.r1}k \\implies k = ${boss.k}$.`,
          canonical_answer: String(boss.k),
          answer_type: "rational",
        },
      ],
    };
  }

  // =========================================================================
  // 5. TRIGONOMETRY
  // =========================================================================
  if (dna.family === "trigonometry") {
    const eT = pick(
      [
        { expr: "\\sin(30^\\circ) + \\sin(30^\\circ)", ans: "1", type: "rational" as const, s1: "1/2", sol: "$\\frac{1}{2} + \\frac{1}{2} = 1$ (whereas $\\sin(60^\\circ) = \\frac{\\sqrt{3}}{2} \\neq 1$)." },
        { expr: "\\cos(60^\\circ) + \\cos(60^\\circ)", ans: "1", type: "rational" as const, s1: "1/2", sol: "$\\frac{1}{2} + \\frac{1}{2} = 1$." },
        { expr: "\\tan(45^\\circ) + \\sin(30^\\circ)", ans: "3/2", type: "rational" as const, s1: "1", sol: "$1 + \\frac{1}{2} = \\frac{3}{2}$." },
      ],
      seed,
    );
    const mT = pick(
      [
        { expr: "\\cos(60^\\circ) + \\sin(30^\\circ) + \\tan(45^\\circ)", ans: "2", type: "rational" as const, trap: "1", sol: "$\\frac{1}{2} + \\frac{1}{2} + 1 = 2$." },
        { expr: "\\sin(30^\\circ) + \\cos(30^\\circ)", ans: "(1 + sqrt(3))/2", type: "trig_exact" as const, trap: "1", sol: "$\\frac{1}{2} + \\frac{\\sqrt{3}}{2} = \\frac{1 + \\sqrt{3}}{2}$." },
        { expr: "2\\sin(30^\\circ) + 3\\cos(60^\\circ)", ans: "5/2", type: "rational" as const, trap: "1", sol: "$2(\\frac{1}{2}) + 3(\\frac{1}{2}) = \\frac{5}{2}$." },
      ],
      seed,
    );
    const hT = pick(
      [
        { expr: "2\\tan^2(45^\\circ) + \\cos^2(30^\\circ) - \\sin^2(60^\\circ)", ans: "2", type: "rational" as const, sol: "$2(1) + \\frac{3}{4} - \\frac{3}{4} = 2$." },
        { expr: "4\\sin^2(30^\\circ) + 3\\tan^2(45^\\circ) - 2\\cos(60^\\circ)", ans: "3", type: "rational" as const, sol: "$4(\\frac{1}{4}) + 3(1) - 1 = 3$." },
        { expr: "\\sin(60^\\circ)\\cos(30^\\circ) + \\sin(30^\\circ)\\cos(60^\\circ)", ans: "1", type: "rational" as const, sol: "$\\frac{3}{4} + \\frac{1}{4} = 1$." },
      ],
      seed,
    );

    return {
      grade_level: dna.gradeLevel,
      topic: "Trigonometry",
      misconception_slug: params.misconceptionSlug ?? "distributes_trig_function",
      misconception_label: params.misconceptionLabel ?? "Distributes trig linearly",
      dna,
      questions: [
        {
          level_order: 1,
          difficulty: "easy",
          title: "Warmup: Substitute Ratios First",
          problem_prompt: `Evaluate $${eT.expr}$ by substituting standard ratios first.`,
          why_similar: "Demonstrates clearly why trig functions evaluate each angle BEFORE adding.",
          hint: "Replace each trig ratio from the 0°–90° table first, then add the fractions.",
          scaffold_steps: [
            {
              step_number: 1,
              prompt: `What is the exact value of the first term in $${eT.expr}$?`,
              placeholder: "Exact ratio",
              expected_answer: eT.s1,
              answer_type: "rational",
              hint: "Recall $\\sin(30^\\circ) = \\cos(60^\\circ) = 1/2$ and $\\tan(45^\\circ) = 1$.",
            },
            {
              step_number: 2,
              prompt: "Now combine both substituted values:",
              placeholder: "Final answer",
              expected_answer: eT.ans,
              answer_type: eT.type,
              hint: "Add the two rational values you substituted.",
            },
          ],
          trap_answers: [
            {
              wrong_answer: "sqrt(3)/2",
              answer_type: "trig_exact",
              diagnosis: "Trap Caught! You added the angles inside $\\sin(30^\\circ + 30^\\circ) = \\sin(60^\\circ) = \\frac{\\sqrt{3}}{2}$ instead of adding the ratios $\\frac{1}{2} + \\frac{1}{2} = 1$!",
              misconception_slug: "distributes_trig_function",
            },
          ],
          step_by_step_solution: eT.sol,
          canonical_answer: eT.ans,
          answer_type: eT.type,
        },
        {
          level_order: 2,
          difficulty: "medium",
          title: "Direct Transfer: Multi-Angle Table Evaluation",
          problem_prompt: `Find the exact value of $${mT.expr}$.`,
          why_similar: "NCERT Class 10 Ex 8.2 direct transfer testing exact substitution.",
          hint: "Substitute $\\sin(30^\\circ)=1/2, \\cos(60^\\circ)=1/2, \\cos(30^\\circ)=\\sqrt{3}/2, \\tan(45^\\circ)=1$.",
          scaffold_steps: [],
          trap_answers: [
            {
              wrong_answer: mT.trap,
              answer_type: "rational",
              diagnosis: "Trap Caught! Do not merge angles linearly—evaluate each trig ratio separately and add!",
              misconception_slug: "distributes_trig_function",
            },
          ],
          step_by_step_solution: mT.sol,
          canonical_answer: mT.ans,
          answer_type: mT.type,
        },
        {
          level_order: 3,
          difficulty: "hard",
          title: "Board Exam Challenge: Squared Ratios & Products",
          problem_prompt: `Evaluate the NCERT expression: $${hT.expr}$.`,
          why_similar: "Combines exact ratio substitution with powers and products.",
          hint: "Remember $\\sin^2(\\theta) = (\\sin \\theta)^2$ — substitute first, then square.",
          scaffold_steps: [],
          trap_answers: [],
          step_by_step_solution: hT.sol,
          canonical_answer: hT.ans,
          answer_type: hT.type,
        },
        {
          level_order: 4,
          difficulty: "boss",
          title: "BOSS HOTS: NCERT Ex 8.2 Classic Board Problem",
          problem_prompt: `Evaluate $\\frac{5\\cos^2(60^\\circ) + 4\\sec^2(30^\\circ) - \\tan^2(45^\\circ)}{\\sin^2(30^\\circ) + \\cos^2(30^\\circ)}$ as an exact fraction.`,
          why_similar: "Actual CBSE Class 10 Board favorite testing fractions + trig identities together!",
          hint: "Denominator $\\sin^2(30^\\circ) + \\cos^2(30^\\circ) = 1$, and $\\sec(30^\\circ) = \\frac{2}{\\sqrt{3}}$ so $\\sec^2(30^\\circ) = \\frac{4}{3}$.",
          scaffold_steps: [],
          trap_answers: [],
          step_by_step_solution: `Numerator $= 5(\\frac{1}{4}) + 4(\\frac{4}{3}) - 1 = \\frac{5}{4} + \\frac{16}{3} - 1 = \\frac{15 + 64 - 12}{12} = \\frac{67}{12}$; denominator $= 1$. Answer $= \\frac{67}{12}$.`,
          canonical_answer: "67/12",
          answer_type: "rational",
        },
      ],
    };
  }

  // =========================================================================
  // 6. ARITHMETIC PROGRESSIONS (AP)
  // =========================================================================
  if (dna.family === "ap") {
    const ap = pick(
      [
        { a: 2, d: 3, n1: 5, n2: 10, n3: 8, targetN: 16, targetVal: 47 },
        { a: 4, d: 5, n1: 4, n2: 11, n3: 6, targetN: 15, targetVal: 74 },
        { a: 3, d: 5, n1: 5, n2: 12, n3: 10, targetN: 16, targetVal: 78 },
      ] as const,
      seed,
    );
    const ans1 = ap.a + (ap.n1 - 1) * ap.d;
    const ans2 = ap.a + (ap.n2 - 1) * ap.d;
    const ans3 = (ap.n3 * (2 * ap.a + (ap.n3 - 1) * ap.d)) / 2;

    return {
      grade_level: dna.gradeLevel,
      topic: "Arithmetic Progressions (AP)",
      misconception_slug: params.misconceptionSlug ?? "ap_nth_term_offset",
      misconception_label: params.misconceptionLabel ?? "Uses n instead of n-1",
      dna,
      questions: [
        {
          level_order: 1,
          difficulty: "easy",
          title: "Warmup: Guided nth Term",
          problem_prompt: `Find the $${ap.n1}$th term of the AP $${ap.a}, ${ap.a + ap.d}, ${ap.a + 2 * ap.d}, \\dots$`,
          why_similar: "Checks $a + (n-1)d$ on a small $n$ you can count directly.",
          hint: `First term $a = ${ap.a}$, common difference $d = ${ap.d}$. Take $(n - 1) = ${ap.n1 - 1}$ jumps!`,
          scaffold_steps: [
            {
              step_number: 1,
              prompt: `What is the common difference $d$ of $${ap.a}, ${ap.a + ap.d}, ${ap.a + 2 * ap.d}, \\dots$?`,
              placeholder: "Common difference d",
              expected_answer: String(ap.d),
              answer_type: "rational",
              hint: `Subtract term 1 from term 2: $${ap.a + ap.d} - ${ap.a}$.`,
            },
            {
              step_number: 2,
              prompt: `Now compute $a_{${ap.n1}} = ${ap.a} + (${ap.n1} - 1)(${ap.d})$:`,
              placeholder: "Final answer",
              expected_answer: String(ans1),
              answer_type: "rational",
              hint: `Compute $${ap.a} + ${ap.n1 - 1} \\times ${ap.d}$.`,
            },
          ],
          trap_answers: [
            {
              wrong_answer: String(ap.a + ap.n1 * ap.d),
              answer_type: "rational",
              diagnosis: `Trap Caught! You used $a + n \\cdot d$ instead of $a + (n - 1)d$—the first term already starts at $n = 1$!`,
              misconception_slug: "ap_nth_term_offset",
            },
          ],
          step_by_step_solution: `$a_{${ap.n1}} = ${ap.a} + (${ap.n1} - 1)(${ap.d}) = ${ans1}$.`,
          canonical_answer: String(ans1),
          answer_type: "rational",
        },
        {
          level_order: 2,
          difficulty: "medium",
          title: "Direct Transfer: nth Term Formula",
          problem_prompt: `Find the $${ap.n2}$th term of the AP $${ap.a}, ${ap.a + ap.d}, ${ap.a + 2 * ap.d}, \\dots$`,
          why_similar: "Direct NCERT Class 10 Ex 5.2 transfer.",
          hint: `Use $a_n = a + (n - 1)d$ with $n - 1 = ${ap.n2 - 1}$.`,
          scaffold_steps: [],
          trap_answers: [
            {
              wrong_answer: String(ap.a + ap.n2 * ap.d),
              answer_type: "rational",
              diagnosis: `Trap Caught! Remember $(n - 1) = ${ap.n2 - 1}$, not $${ap.n2}$!`,
              misconception_slug: "ap_nth_term_offset",
            },
          ],
          step_by_step_solution: `$a_{${ap.n2}} = ${ap.a} + ${ap.n2 - 1}(${ap.d}) = ${ans2}$.`,
          canonical_answer: String(ans2),
          answer_type: "rational",
        },
        {
          level_order: 3,
          difficulty: "hard",
          title: "Exam Challenge: Sum of First n Terms",
          problem_prompt: `Find the sum of the first $${ap.n3}$ terms ($S_{${ap.n3}}$) of the AP $${ap.a}, ${ap.a + ap.d}, ${ap.a + 2 * ap.d}, \\dots$`,
          why_similar: "Extends single-term mastery to full series sum $S_n$.",
          hint: `Use $S_n = \\frac{n}{2}[2a + (n - 1)d]$.`,
          scaffold_steps: [],
          trap_answers: [],
          step_by_step_solution: `$S_{${ap.n3}} = \\frac{${ap.n3}}{2}[2(${ap.a}) + ${ap.n3 - 1}(${ap.d})] = ${ans3}$.`,
          canonical_answer: String(ans3),
          answer_type: "rational",
        },
        {
          level_order: 4,
          difficulty: "boss",
          title: "BOSS HOTS: Reverse Term Position",
          problem_prompt: `Which term number ($n$) of the AP $${ap.a}, ${ap.a + ap.d}, ${ap.a + 2 * ap.d}, \\dots$ is equal to $${ap.targetVal}$?`,
          why_similar: "Classic NCERT reverse AP problem solving for $n$.",
          hint: `Set $${ap.a} + (n - 1)(${ap.d}) = ${ap.targetVal}$ and solve for $n$ (don't forget $+1$ at the end!).`,
          scaffold_steps: [],
          trap_answers: [
            {
              wrong_answer: String(ap.targetN - 1),
              answer_type: "rational",
              diagnosis: `Trap Caught! $${ap.targetN - 1}$ equals $n - 1$, so add $1$ to get $n = ${ap.targetN}$!`,
              misconception_slug: "ap_nth_term_offset",
            },
          ],
          step_by_step_solution: `$(n - 1)(${ap.d}) = ${ap.targetVal - ap.a} \\implies n - 1 = ${ap.targetN - 1} \\implies n = ${ap.targetN}$.`,
          canonical_answer: String(ap.targetN),
          answer_type: "rational",
        },
      ],
    };
  }

  // =========================================================================
  // 7. EXPONENTS, PERCENTAGES, GEOMETRY (Compact dedicated families)
  // =========================================================================
  if (dna.family === "exponents") {
    const base = pick([2, 3, 5] as const, seed);
    return {
      grade_level: dna.gradeLevel,
      topic: "Exponents & Powers",
      misconception_slug: params.misconceptionSlug ?? "multiplies_exponents_on_product",
      misconception_label: params.misconceptionLabel ?? "Exponent law mix-up",
      dna,
      questions: [
        {
          level_order: 1,
          difficulty: "easy",
          title: "Warmup: Product Law of Exponents",
          problem_prompt: `If $${base}^2 \\times ${base}^3 = ${base}^k$, find $k$.`,
          why_similar: "Checks adding exponents when multiplying equal bases.",
          hint: "When bases are equal and multiplied, ADD the exponents: $a^m \\times a^n = a^{m+n}$.",
          scaffold_steps: [
            {
              step_number: 1,
              prompt: "When multiplying powers with the same base, add $2 + 3$:",
              placeholder: "Value of k",
              expected_answer: "5",
              answer_type: "rational",
              hint: "$2 + 3 = 5$.",
            },
          ],
          trap_answers: [
            {
              wrong_answer: "6",
              answer_type: "rational",
              diagnosis: "Trap Caught! You multiplied the exponents ($2 \\times 3 = 6$) instead of adding them ($2 + 3 = 5$)!",
              misconception_slug: "multiplies_exponents_on_product",
            },
          ],
          step_by_step_solution: `$${base}^2 \\times ${base}^3 = ${base}^{2+3} = ${base}^5 \\implies k = 5$.`,
          canonical_answer: "5",
          answer_type: "rational",
        },
        {
          level_order: 2,
          difficulty: "medium",
          title: "Direct Transfer: Quotient Law",
          problem_prompt: `Simplify $\\frac{${base}^7}{${base}^4}$ and write the numerical value.`,
          why_similar: "Tests subtracting exponents cleanly.",
          hint: `Subtract exponents: $${base}^{7 - 4} = ${base}^3$.`,
          scaffold_steps: [],
          trap_answers: [],
          step_by_step_solution: `$${base}^{7-4} = ${base}^3 = ${base ** 3}$.`,
          canonical_answer: String(base ** 3),
          answer_type: "rational",
        },
        {
          level_order: 3,
          difficulty: "hard",
          title: "Exam Challenge: Combined Power-of-a-Power",
          problem_prompt: `Find $m$ if $(${base}^2)^3 \\times ${base}^2 = ${base}^m$.`,
          why_similar: "Combines $(a^p)^q = a^{pq}$ with $a^x \\times a^y = a^{x+y}$.",
          hint: "First multiply $2 \\times 3 = 6$, then add $+ 2$.",
          scaffold_steps: [],
          trap_answers: [],
          step_by_step_solution: `$${base}^6 \\times ${base}^2 = ${base}^8 \\implies m = 8$.`,
          canonical_answer: "8",
          answer_type: "rational",
        },
        {
          level_order: 4,
          difficulty: "boss",
          title: "BOSS HOTS: Solve Exponential Equation",
          problem_prompt: `Find $m$ if $${base}^{m+1} \\times ${base}^3 = ${base}^9$.`,
          why_similar: "CBSE Class 8 HOTS solving for an unknown inside an exponent.",
          hint: "Set $(m + 1) + 3 = 9$ and solve for $m$.",
          scaffold_steps: [],
          trap_answers: [],
          step_by_step_solution: `$m + 4 = 9 \\implies m = 5$.`,
          canonical_answer: "5",
          answer_type: "rational",
        },
      ],
    };
  }

  if (dna.family === "percentages_ratios" || dna.family === "geometry_mensuration") {
    const isGeom = dna.family === "geometry_mensuration";
    if (isGeom) {
      const g = pick(
        [
          { a1: 50, a2: 60, leg1: 6, leg2: 8, hyp: 10, l: 8, b: 5, h: 4 },
          { a1: 45, a2: 75, leg1: 5, leg2: 12, hyp: 13, l: 10, b: 4, h: 3 },
          { a1: 35, a2: 85, leg1: 8, leg2: 15, hyp: 17, l: 6, b: 5, h: 5 },
        ] as const,
        seed,
      );
      const ans1 = 180 - g.a1 - g.a2;
      const ans3 = 2 * (g.l * g.b + g.b * g.h + g.h * g.l);
      const bossArea = (g.leg1 * g.leg2) / 2;

      return {
        grade_level: dna.gradeLevel,
        topic: "Geometry & Mensuration",
        misconception_slug: params.misconceptionSlug ?? "formula_mixup",
        misconception_label: params.misconceptionLabel ?? "Formula mix-up",
        dna,
        questions: [
          {
            level_order: 1,
            difficulty: "easy",
            title: "Warmup: Triangle Angle Sum",
            problem_prompt: `Two angles of a triangle are $${g.a1}^\\circ$ and $${g.a2}^\\circ$. Find the third angle.`,
            why_similar: "Reinforces $A + B + C = 180^\\circ$.",
            hint: `Subtract $${g.a1} + ${g.a2}$ from $180$.`,
            scaffold_steps: [
              {
                step_number: 1,
                prompt: `Add the two given angles: $${g.a1} + ${g.a2} =$`,
                placeholder: "Sum of 2 angles",
                expected_answer: String(g.a1 + g.a2),
                answer_type: "rational",
                hint: `Compute $${g.a1} + ${g.a2}$.`,
              },
              {
                step_number: 2,
                prompt: `Subtract from $180^\\circ$:`,
                placeholder: "Third angle",
                expected_answer: String(ans1),
                answer_type: "rational",
                hint: `Compute $180 - ${g.a1 + g.a2}$.`,
              },
            ],
            trap_answers: [],
            step_by_step_solution: `$180 - (${g.a1} + ${g.a2}) = ${ans1}^\\circ$.`,
            canonical_answer: String(ans1),
            answer_type: "rational",
          },
          {
            level_order: 2,
            difficulty: "medium",
            title: "Direct Transfer: Pythagoras Hypotenuse",
            problem_prompt: `A right triangle has legs $${g.leg1}\\text{ cm}$ and $${g.leg2}\\text{ cm}$. Find the hypotenuse.`,
            why_similar: "Applies $c^2 = a^2 + b^2$ cleanly.",
            hint: `Square both legs, add, then take $\\sqrt{\\dots}$.`,
            scaffold_steps: [],
            trap_answers: [
              {
                wrong_answer: String(g.leg1 + g.leg2),
                answer_type: "rational",
                diagnosis: "Trap Caught! You added the legs directly instead of squaring them first ($\\sqrt{a^2 + b^2}$)!",
                misconception_slug: "formula_mixup",
              },
            ],
            step_by_step_solution: `$\\sqrt{${g.leg1 * g.leg1} + ${g.leg2 * g.leg2}} = ${g.hyp}$.`,
            canonical_answer: String(g.hyp),
            answer_type: "rational",
          },
          {
            level_order: 3,
            difficulty: "hard",
            title: "Exam Challenge: Cuboid Total Surface Area",
            problem_prompt: `Find the total surface area ($\\text{cm}^2$) of a cuboid of size $${g.l} \\times ${g.b} \\times ${g.h}\\text{ cm}$.`,
            why_similar: "Multi-step NCERT mensuration formula.",
            hint: "Use $2(lb + bh + hl)$.",
            scaffold_steps: [],
            trap_answers: [],
            step_by_step_solution: `$2(${g.l * g.b} + ${g.b * g.h} + ${g.h * g.l}) = ${ans3}$.`,
            canonical_answer: String(ans3),
            answer_type: "rational",
          },
          {
            level_order: 4,
            difficulty: "boss",
            title: "BOSS HOTS: Right Triangle Area from Hypotenuse",
            problem_prompt: `A right triangle has hypotenuse $${g.hyp}\\text{ cm}$ and one leg $${g.leg1}\\text{ cm}$. Find its **area** (in $\\text{cm}^2$).`,
            why_similar: "Two-step CBSE HOTS: find missing leg via Pythagoras, then compute $\\frac{1}{2} \\times \\text{base} \\times \\text{height}$.",
            hint: `Find the second leg $\\sqrt{${g.hyp}^2 - ${g.leg1}^2} = ${g.leg2}$, then multiply $\\frac{1}{2}(${g.leg1})(${g.leg2})$.`,
            scaffold_steps: [],
            trap_answers: [],
            step_by_step_solution: `Other leg $= ${g.leg2}\\text{ cm}$, so Area $= \\frac{1}{2} \\times ${g.leg1} \\times ${g.leg2} = ${bossArea}\\text{ cm}^2$.`,
            canonical_answer: String(bossArea),
            answer_type: "rational",
          },
        ],
      };
    }

    const p = pick(
      [
        { pct: 25, base: 80, rA: 3, rB: 5, total: 64, disc: 20, price: 250 },
        { pct: 20, base: 90, rA: 2, rB: 3, total: 75, disc: 15, price: 400 },
        { pct: 10, base: 140, rA: 3, rB: 4, total: 84, disc: 25, price: 320 },
      ] as const,
      seed,
    );
    const ans1 = (p.pct * p.base) / 100;
    const ans2 = (p.rA * p.total) / (p.rA + p.rB);
    const ans3 = p.price - (p.disc * p.price) / 100;

    return {
      grade_level: dna.gradeLevel,
      topic: dna.topic,
      misconception_slug: params.misconceptionSlug ?? "percent_base_confusion",
      misconception_label: params.misconceptionLabel ?? "Percent base slip",
      dna,
      questions: [
        {
          level_order: 1,
          difficulty: "easy",
          title: "Warmup: Benchmark Percentage",
          problem_prompt: `Calculate $${p.pct}\\%$ of $${p.base}$.`,
          why_similar: "Builds converting percent to $/100$ cleanly.",
          hint: `Multiply $\\frac{${p.pct}}{100} \\times ${p.base}$.`,
          scaffold_steps: [
            {
              step_number: 1,
              prompt: `Write $${p.pct}\\%$ as a simplified fraction:`,
              placeholder: "e.g., 1/4",
              expected_answer: simplifyFrac(p.pct, 100),
              answer_type: "rational",
              hint: `Divide $${p.pct}$ by $100$.`,
            },
            {
              step_number: 2,
              prompt: `Multiply that fraction by $${p.base}$:`,
              placeholder: "Final answer",
              expected_answer: String(ans1),
              answer_type: "rational",
              hint: `Compute $\\frac{${p.pct}}{100} \\times ${p.base}$.`,
            },
          ],
          trap_answers: [],
          step_by_step_solution: `$\\frac{${p.pct}}{100} \\times ${p.base} = ${ans1}$.`,
          canonical_answer: String(ans1),
          answer_type: "rational",
        },
        {
          level_order: 2,
          difficulty: "medium",
          title: "Direct Transfer: Ratio Division",
          problem_prompt: `Divide $${p.total}$ notebooks in ratio $${p.rA}:${p.rB}$. How many does the first share receive?`,
          why_similar: "Applies total ratio parts cleanly.",
          hint: `Total parts $= ${p.rA + p.rB}$.`,
          scaffold_steps: [],
          trap_answers: [],
          step_by_step_solution: `$\\frac{${p.rA}}{${p.rA + p.rB}} \\times ${p.total} = ${ans2}$.`,
          canonical_answer: String(ans2),
          answer_type: "rational",
        },
        {
          level_order: 3,
          difficulty: "hard",
          title: "Exam Challenge: Discount Selling Price",
          problem_prompt: `A bag marked at ₹$${p.price}$ has a $${p.disc}\\%$ discount. Find the selling price (in ₹).`,
          why_similar: "Two-step commercial arithmetic word problem.",
          hint: `Subtract $${p.disc}\\%$ of $${p.price}$ from $${p.price}$.`,
          scaffold_steps: [],
          trap_answers: [
            {
              wrong_answer: String((p.disc * p.price) / 100),
              answer_type: "rational",
              diagnosis: "Trap Caught! That's the *discount amount*—subtract it from the marked price to find the selling price!",
              misconception_slug: "percent_base_confusion",
            },
          ],
          step_by_step_solution: `$${p.price} - ${(p.disc * p.price) / 100} = ${ans3}$.`,
          canonical_answer: String(ans3),
          answer_type: "rational",
        },
        {
          level_order: 4,
          difficulty: "boss",
          title: "BOSS HOTS: Reverse Original Price",
          problem_prompt: `After a $20\\%$ discount, a textbook costs ₹$240$. What was its **original marked price** (in ₹)?`,
          why_similar: "CBSE HOTS reverse-percentage trap (never just add 20% of 240!).",
          hint: "₹240 equals $80\\%$ of the original price: solve $0.80 \\times P = 240$.",
          scaffold_steps: [],
          trap_answers: [
            {
              wrong_answer: "288",
              answer_type: "rational",
              diagnosis: "Trap Caught! Adding $20\\%$ of ₹240 gives ₹288, which is wrong because the discount was $20\\%$ of the ORIGINAL price ($0.8P = 240 \\implies P = 300$)!",
              misconception_slug: "percent_base_confusion",
            },
          ],
          step_by_step_solution: `$0.80 \\times P = 240 \\implies P = \\frac{240}{0.8} = 300$.`,
          canonical_answer: "300",
          answer_type: "rational",
        },
      ],
    };
  }

  // =========================================================================
  // 8. FLAGSHIP FAMILY: ALGEBRAIC IDENTITIES (Mirrors exact variable & + / -!)
  // =========================================================================
  const v = dna.variable;
  const isDiff = dna.subtype === "square_diff";
  const sign: "+" | "-" = isDiff ? "-" : "+";
  const easyB = pick([2, 3, 4, 1] as const, seed);
  const medB = pick([5, 6, 7, 8] as const, seed);
  const hardPair = pick(
    [
      { a: 2, b: 3 },
      { a: 3, b: 2 },
      { a: 2, b: 5 },
      { a: 3, b: 4 },
    ] as const,
    seed,
  );
  const bossB = pick([7, 6, 9, 8] as const, seed);

  const easyMid = 2 * easyB;
  const easyB2 = easyB * easyB;
  const easyAns = `${v}^2 ${sign} ${easyMid}${v} + ${easyB2}`;

  const medMid = 2 * medB;
  const medB2 = medB * medB;
  const medAns = `${v}^2 ${sign} ${medMid}${v} + ${medB2}`;

  const hardA2 = hardPair.a * hardPair.a;
  const hardMid = 2 * hardPair.a * hardPair.b;
  const hardB2 = hardPair.b * hardPair.b;
  const hardAns = `${hardA2}${v}^2 ${sign} ${hardMid}${v} + ${hardB2}`;

  return {
    grade_level: dna.gradeLevel,
    topic: "Algebraic Identities",
    misconception_slug: params.misconceptionSlug ?? "drops_middle_term",
    misconception_label: params.misconceptionLabel ?? "Drops 2ab term",
    dna,
    questions: [
      {
        level_order: 1,
        difficulty: "easy",
        title: loc(
          lang,
          `Warmup: Guided (${v} ${sign} ${easyB})² Builder`,
          `आसान: चरणबद्ध (${v} ${sign} ${easyB})²`,
          `सोपे: टप्प्याटप्प्याने (${v} ${sign} ${easyB})²`,
        ),
        problem_prompt: loc(
          lang,
          `Expand $(${v} ${sign} ${easyB})^2$ completely.`,
          `विस्तार कीजिए: $(${v} ${sign} ${easyB})^2$`,
          `विस्तार करा: $(${v} ${sign} ${easyB})^2$`,
        ),
        why_similar: `Mirrors your exact variable $${v}$ and sign \`${sign}\` with small numbers and step-by-step scaffolding.`,
        hint: `Write $(${v} ${sign} ${easyB})(${v} ${sign} ${easyB})$: remember the middle term $${sign}2(${v})(${easyB})$ and $+${easyB2}$ at the end!`,
        scaffold_steps: [
          {
            step_number: 1,
            prompt: `Step 1: What is the middle $2ab$ term (with sign) for $(${v} ${sign} ${easyB})^2$?`,
            placeholder: `e.g., ${isDiff ? "-" : ""}${easyMid}${v}`,
            expected_answer: `${isDiff ? "-" : ""}${easyMid}${v}`,
            answer_type: "algebraic",
            hint: `Compute $${sign}2 \\cdot ${v} \\cdot ${easyB}$.`,
          },
          {
            step_number: 2,
            prompt: `Step 2: What is the constant term $(${isDiff ? `-${easyB}` : `${easyB}`})^2$?`,
            placeholder: "Constant term",
            expected_answer: String(easyB2),
            answer_type: "rational",
            hint: `Squaring any real number (positive or negative) always gives a POSITIVE constant!`,
          },
          {
            step_number: 3,
            prompt: `Step 3: Combine $${v}^2$, your middle term, and constant into the full expansion:`,
            placeholder: `${v}^2 ${sign} ... + ${easyB2}`,
            expected_answer: easyAns,
            answer_type: "algebraic",
            hint: `Combine $${v}^2 ${sign} ${easyMid}${v} + ${easyB2}$.`,
          },
        ],
        trap_answers: [
          {
            wrong_answer: `${v}^2 + ${easyB2}`,
            answer_type: "algebraic",
            diagnosis: `Trap Caught! You squared both terms and dropped the middle $${sign}${easyMid}${v}$ term! Expand $(${v} ${sign} ${easyB})(${v} ${sign} ${easyB})$ term-by-term.`,
            misconception_slug: "drops_middle_term",
          },
          ...(isDiff
            ? [
                {
                  wrong_answer: `${v}^2 - ${easyMid}${v} - ${easyB2}`,
                  answer_type: "algebraic" as const,
                  diagnosis: `Trap Caught! Great middle term ($-${easyMid}${v}$), but check the last term: $(-${easyB}) \\times (-${easyB}) = +${easyB2}$, not $-${easyB2}$!`,
                  misconception_slug: "negative_square_sign_error",
                },
                {
                  wrong_answer: `${v}^2 - ${easyB2}`,
                  answer_type: "algebraic" as const,
                  diagnosis: `Trap Caught! $(${v} - ${easyB})^2$ is NOT $${v}^2 - ${easyB2}$—remember the middle $-${easyMid}${v}$ term AND that $(-${easyB})^2 = +${easyB2}$!`,
                  misconception_slug: "drops_middle_term",
                },
              ]
            : []),
        ],
        step_by_step_solution: `$(${v} ${sign} ${easyB})^2 = ${v}^2 ${sign} 2(${v})(${easyB}) + ${easyB}^2 = ${easyAns}$.`,
        canonical_answer: easyAns,
        answer_type: "algebraic",
      },
      {
        level_order: 2,
        difficulty: "medium",
        title: loc(lang, "Direct Transfer: NCERT Identity", "मध्यम: मानक सर्वसमिका", "मध्यम: मानक विस्तार सूत्र"),
        problem_prompt: loc(
          lang,
          `Expand $(${v} ${sign} ${medB})^2$ completely.`,
          `पूरा विस्तार कीजिए: $(${v} ${sign} ${medB})^2$`,
          `पूर्ण विस्तार करा: $(${v} ${sign} ${medB})^2$`,
        ),
        why_similar: `Direct transfer mirroring your exact identity $(a ${sign} b)^2$ with variable $${v}$.`,
        hint: `Apply $(a ${sign} b)^2 = a^2 ${sign} 2ab + b^2$ with $a = ${v}$ and $b = ${medB}$.`,
        scaffold_steps: [
          {
            step_number: 1,
            prompt: `Quick check: what is the middle $2ab$ term for $(${v} ${sign} ${medB})^2$?`,
            placeholder: `Middle term`,
            expected_answer: `${isDiff ? "-" : ""}${medMid}${v}`,
            answer_type: "algebraic",
            hint: `Compute $${sign}2(${v})(${medB})$.`,
          },
        ],
        trap_answers: [
          {
            wrong_answer: `${v}^2 + ${medB2}`,
            answer_type: "algebraic",
            diagnosis: `Trap Caught! You dropped the middle $2ab$ term ($${sign}${medMid}${v}$)!`,
            misconception_slug: "drops_middle_term",
          },
          ...(isDiff
            ? [
                {
                  wrong_answer: `${v}^2 - ${medMid}${v} - ${medB2}`,
                  answer_type: "algebraic" as const,
                  diagnosis: `Trap Caught! Remember $(-${medB})^2 = +${medB2}$, never $-${medB2}$!`,
                  misconception_slug: "negative_square_sign_error",
                },
                {
                  wrong_answer: `${v}^2 - ${medB2}`,
                  answer_type: "algebraic" as const,
                  diagnosis: `Trap Caught! You dropped $-${medMid}${v}$ and made the constant negative—check $(${v} - ${medB})(${v} - ${medB})$!`,
                  misconception_slug: "drops_middle_term",
                },
              ]
            : []),
        ],
        step_by_step_solution: `$(${v} ${sign} ${medB})^2 = ${v}^2 ${sign} 2(${v})(${medB}) + ${medB}^2 = ${medAns}$.`,
        canonical_answer: medAns,
        answer_type: "algebraic",
      },
      {
        level_order: 3,
        difficulty: "hard",
        title: loc(lang, "Exam Challenge: Leading Coefficient Twist", "कठिन: गुणांक और चिह्न चुनौती", "कठीण: सहगुणक आव्हान"),
        problem_prompt: loc(
          lang,
          `Expand $(${hardPair.a}${v} ${sign} ${hardPair.b})^2$ completely.`,
          `विस्तार कीजिए: $(${hardPair.a}${v} ${sign} ${hardPair.b})^2$`,
          `विस्तार करा: $(${hardPair.a}${v} ${sign} ${hardPair.b})^2$`,
        ),
        why_similar: `Board-level twist: remember to square the coefficient $${hardPair.a}$ on $${v}$ AND compute $2(${hardPair.a}${v})(${hardPair.b})$!`,
        hint: `Here $a = ${hardPair.a}${v}$ (so $a^2 = ${hardA2}${v}^2$) and $b = ${hardPair.b}$.`,
        scaffold_steps: [],
        trap_answers: [
          {
            wrong_answer: `${hardA2}${v}^2 + ${hardB2}`,
            answer_type: "algebraic",
            diagnosis: `Trap Caught! You dropped the middle term $${sign}${hardMid}${v}$!`,
            misconception_slug: "drops_middle_term",
          },
          {
            wrong_answer: `${hardPair.a}${v}^2 ${sign} ${hardMid}${v} + ${hardB2}`,
            answer_type: "algebraic",
            diagnosis: `Trap Caught! Great $2ab$ term, but remember $(${hardPair.a}${v})^2 = ${hardA2}${v}^2$—square the coefficient $${hardPair.a}$ too!`,
            misconception_slug: "drops_middle_term",
          },
        ],
        step_by_step_solution: `$(${hardPair.a}${v} ${sign} ${hardPair.b})^2 = (${hardPair.a}${v})^2 ${sign} 2(${hardPair.a}${v})(${hardPair.b}) + (${hardPair.b})^2 = ${hardAns}$.`,
        canonical_answer: hardAns,
        answer_type: "algebraic",
      },
      {
        level_order: 4,
        difficulty: "boss",
        title: "BOSS HOTS: Reverse Missing Coefficient k",
        problem_prompt: `Find the positive value of $k$ such that $${v}^2 ${sign} k${v} + ${bossB * bossB} = (${v} ${sign} ${bossB})^2$.`,
        why_similar: `CBSE HOTS reverse-engineering challenge proving true mastery of the $2ab$ middle term!`,
        hint: `Expand $(${v} ${sign} ${bossB})^2$ and match the coefficient of $${v}$ with $k$.`,
        scaffold_steps: [],
        trap_answers: [
          {
            wrong_answer: String(bossB),
            answer_type: "rational",
            diagnosis: `Trap Caught! Remember the middle term is **$2ab$**, not $ab$—multiply $${bossB}$ by $2$ to get $${2 * bossB}$!`,
            misconception_slug: "drops_middle_term",
          },
        ],
        step_by_step_solution: `$(${v} ${sign} ${bossB})^2 = ${v}^2 ${sign} ${2 * bossB}${v} + ${bossB * bossB} \\implies k = ${2 * bossB}$.`,
        canonical_answer: String(2 * bossB),
        answer_type: "rational",
      },
    ],
  };
}
