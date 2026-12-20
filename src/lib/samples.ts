export type SupportedLanguage = "en" | "hi" | "mr";

export const GRADE_OPTIONS = [
  "All Classes",
  "Class 6",
  "Class 7",
  "Class 8",
  "Class 9",
  "Class 10",
] as const;

export const TOPIC_OPTIONS = [
  "All Topics",
  "LCM & HCF",
  "Fractions",
  "Decimals",
  "Integers",
  "Ratios",
  "Percentages",
  "Exponents & Powers",
  "Algebraic Identities",
  "Linear Equations",
  "Polynomials",
  "Quadratic Equations",
  "Arithmetic Progressions (AP)",
  "Geometry",
  "Mensuration",
  "Coordinate Geometry",
  "Trigonometry",
  "Statistics",
  "Probability",
] as const;

export interface QuickDemoSample {
  id: string;
  grade: "Class 6" | "Class 7" | "Class 9" | "Class 10";
  topic: string;
  badge: string;
  title: Record<SupportedLanguage, string>;
  workText: string;
  previewMath: string;
}

export const QUICK_DEMO_SAMPLES: QuickDemoSample[] = [
  {
    id: "sample_c6_lcm",
    grade: "Class 6",
    topic: "LCM & HCF",
    badge: "Class 6 • LCM & HCF",
    title: {
      en: "LCM of 12 and 18 (confuses HCF with LCM)",
      hi: "12 और 18 का ल.स.प. (HCF और LCM में भ्रम)",
      mr: "12 आणि 18 चा लसावि (मसावि आणि लसावि गोंधळ)",
    },
    workText:
      "Problem: Find the LCM of 12 and 18.\nStep 1: 12 = 2 * 2 * 3\nStep 2: 18 = 2 * 3 * 3\nStep 3: LCM = common factors = 2 * 3 = 6",
    previewMath: "\\text{LCM}(12, 18) = 2 \\times 3 = 6",
  },
  {
    id: "sample_c7_frac",
    grade: "Class 7",
    topic: "Fractions",
    badge: "Class 7 • Fractions",
    title: {
      en: "1/2 + 1/3 = 2/5 (adds denominators)",
      hi: "1/2 + 1/3 = 2/5 (हरों को सीधे जोड़ना)",
      mr: "1/2 + 1/3 = 2/5 (छेद थेट जोडणे)",
    },
    workText:
      "Problem: Add 1/2 + 1/3.\nStep 1: 1/2 + 1/3\nStep 2: = (1 + 1) / (2 + 3)\nStep 3: = 2/5",
    previewMath: "\\frac{1}{2} + \\frac{1}{3} = \\frac{1+1}{2+3} = \\frac{2}{5}",
  },
  {
    id: "sample_c9_alg",
    grade: "Class 9",
    topic: "Algebraic Identities",
    badge: "Class 9 • Algebra",
    title: {
      en: "(x + 3)² = x² + 9 (drops middle 2ab term)",
      hi: "(x + 3)² = x² + 9 (बीच का 2ab पद छोड़ना)",
      mr: "(x + 3)² = x² + 9 (मधले 2ab पद वगळणे)",
    },
    workText:
      "Problem: Expand (x + 3)^2.\nStep 1: (x + 3)^2\nStep 2: = x^2 + 3^2\nStep 3: = x^2 + 9",
    previewMath: "(x + 3)^2 = x^2 + 9",
  },
  {
    id: "sample_c10_trig",
    grade: "Class 10",
    topic: "Trigonometry",
    badge: "Class 10 • Trigonometry",
    title: {
      en: "sin(30°) + sin(60°) = sin(90°) (linear trig)",
      hi: "sin(30°) + sin(60°) = sin(90°) (त्रिकोणमिति वितरण भूल)",
      mr: "sin(30°) + sin(60°) = sin(90°) (त्रिकोणमितीय वितरण चूक)",
    },
    workText:
      "Problem: Evaluate sin(30°) + sin(60°).\nStep 1: sin(30°) + sin(60°)\nStep 2: = sin(30° + 60°)\nStep 3: = sin(90°) = 1",
    previewMath: "\\sin(30^\\circ) + \\sin(60^\\circ) = \\sin(90^\\circ) = 1",
  },
];
