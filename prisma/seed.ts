import crypto from "node:crypto";
import { PrismaClient } from "@prisma/client";
import { hashPassword } from "../src/server/auth/password";

const prisma = new PrismaClient();

interface SeedStudent {
  code: string;
  name: string;
  class_name: "Class 6" | "Class 7" | "Class 8" | "Class 9" | "Class 10";
  preferred_language: "en" | "hi" | "mr";
}

interface SeedSessionSpec {
  studentCode: string;
  grade_level: string;
  topic: string;
  extracted_problem: string;
  student_steps: string[];
  first_wrong_step: string;
  misconception_slug: string;
  misconception_label: string;
  friendly_summary: string;
  status: "teaching" | "proving" | "completed";
  count: number;
  recheckOffsetDays?: number;
  practice_problem?: string;
  practice_canonical_answer?: string;
  practice_answer_type?: string;
}

const STUDENTS: SeedStudent[] = [
  // Class 6 (LCM & HCF, Integers, Ratios)
  { code: "S1", name: "Aarav Kulkarni (Synthetic)", class_name: "Class 6", preferred_language: "en" },
  { code: "S2", name: "Ananya Deshmukh (Synthetic)", class_name: "Class 6", preferred_language: "mr" },
  { code: "S3", name: "Rohan Verma (Synthetic)", class_name: "Class 6", preferred_language: "hi" },
  { code: "S4", name: "Meera Joshi (Synthetic)", class_name: "Class 6", preferred_language: "en" },
  { code: "S5", name: "Kabir Patil (Synthetic)", class_name: "Class 6", preferred_language: "mr" },
  { code: "S6", name: "Diya Sharma (Synthetic)", class_name: "Class 6", preferred_language: "hi" },

  // Class 7 (Fractions, Decimals, Percentages)
  { code: "S7", name: "Vivaan Nair (Synthetic)", class_name: "Class 7", preferred_language: "en" },
  { code: "S8", name: "Ishita Pawar (Synthetic)", class_name: "Class 7", preferred_language: "mr" },
  { code: "S9", name: "Aditya Gupta (Synthetic)", class_name: "Class 7", preferred_language: "hi" },
  { code: "S10", name: "Saanvi Shinde (Synthetic)", class_name: "Class 7", preferred_language: "en" },
  { code: "S11", name: "Arjun Rao (Synthetic)", class_name: "Class 7", preferred_language: "en" },
  { code: "S12", name: "Kavya Mishra (Synthetic)", class_name: "Class 7", preferred_language: "hi" },

  // Class 8 (Linear Equations, Mensuration)
  { code: "S13", name: "Reyansh More (Synthetic)", class_name: "Class 8", preferred_language: "mr" },
  { code: "S14", name: "Nitya Iyer (Synthetic)", class_name: "Class 8", preferred_language: "en" },
  { code: "S15", name: "Devansh Tiwari (Synthetic)", class_name: "Class 8", preferred_language: "hi" },
  { code: "S16", name: "Prisha Sawant (Synthetic)", class_name: "Class 8", preferred_language: "mr" },

  // Class 9 (Algebraic Identities, Polynomials, Geometry)
  { code: "S17", name: "Atharv Gokhale (Synthetic)", class_name: "Class 9", preferred_language: "en" },
  { code: "S18", name: "Tanvi Yadav (Synthetic)", class_name: "Class 9", preferred_language: "hi" },
  { code: "S19", name: "Siddharth Jadhav (Synthetic)", class_name: "Class 9", preferred_language: "mr" },
  { code: "S20", name: "Riya Menon (Synthetic)", class_name: "Class 9", preferred_language: "en" },
  { code: "S21", name: "Harshvardhan Kale (Synthetic)", class_name: "Class 9", preferred_language: "mr" },
  { code: "S22", name: "Pooja Chauhan (Synthetic)", class_name: "Class 9", preferred_language: "hi" },

  // Class 10 (Trigonometry, Quadratic Equations, AP)
  { code: "S23", name: "Vedant Bhosale (Synthetic)", class_name: "Class 10", preferred_language: "mr" },
  { code: "S24", name: "anya Chatterjee (Synthetic)", class_name: "Class 10", preferred_language: "en" },
  { code: "S25", name: "Kunal Saxena (Synthetic)", class_name: "Class 10", preferred_language: "hi" },
  { code: "S26", name: "Shruti Chavan (Synthetic)", class_name: "Class 10", preferred_language: "mr" },
  { code: "S27", name: "Pranav Reddy (Synthetic)", class_name: "Class 10", preferred_language: "en" },
  { code: "S28", name: "Nandini Dubey (Synthetic)", class_name: "Class 10", preferred_language: "hi" },
];

const SESSION_SPECS: SeedSessionSpec[] = [
  // Class 6 — LCM & HCF
  {
    studentCode: "S1",
    grade_level: "Class 6",
    topic: "LCM & HCF",
    extracted_problem: "\\text{Find the LCM of } 12 \\text{ and } 18",
    student_steps: ["12 = 2 \\times 2 \\times 3", "18 = 2 \\times 3 \\times 3", "\\text{LCM} = 2 \\times 3 = 6"],
    first_wrong_step: "\\text{LCM} = 2 \\times 3 = 6",
    misconception_slug: "confuses_lcm_hcf",
    misconception_label: "Confuses LCM/HCF",
    friendly_summary: "Great prime factorisation! You multiplied only the common factors (which gives HCF) instead of taking the highest power of every factor.",
    status: "completed",
    count: 3,
    recheckOffsetDays: 2,
    practice_problem: "Find the LCM of $8$ and $12$.",
    practice_canonical_answer: "24",
    practice_answer_type: "rational",
  },
  {
    studentCode: "S2",
    grade_level: "Class 6",
    topic: "LCM & HCF",
    extracted_problem: "\\text{Find the LCM of } 15 \\text{ and } 20",
    student_steps: ["15 = 3 \\times 5", "20 = 2^2 \\times 5", "\\text{LCM} = 5"],
    first_wrong_step: "\\text{LCM} = 5",
    misconception_slug: "confuses_lcm_hcf",
    misconception_label: "Confuses LCM/HCF",
    friendly_summary: "You found the HCF (5) instead of the smallest common multiple of 15 and 20.",
    status: "completed",
    count: 2,
    recheckOffsetDays: 3,
  },
  {
    studentCode: "S3",
    grade_level: "Class 6",
    topic: "LCM & HCF",
    extracted_problem: "\\text{Find the LCM of } 6 \\text{ and } 9",
    student_steps: ["6 \\times 9 = 54", "\\text{LCM} = 54"],
    first_wrong_step: "\\text{LCM} = 54",
    misconception_slug: "multiplies_without_common_factors",
    misconception_label: "Multiplies raw numbers",
    friendly_summary: "54 is a common multiple, but not the least common multiple because 6 and 9 share a factor of 3.",
    status: "teaching",
    count: 2,
  },
  {
    studentCode: "S4",
    grade_level: "Class 6",
    topic: "LCM & HCF",
    extracted_problem: "\\text{Find the HCF of } 16 \\text{ and } 24",
    student_steps: ["16 = 2^4, \\; 24 = 2^3 \\times 3", "\\text{HCF} = 48"],
    first_wrong_step: "\\text{HCF} = 48",
    misconception_slug: "confuses_lcm_hcf",
    misconception_label: "Confuses LCM/HCF",
    friendly_summary: "48 is the LCM! For HCF we want the largest factor that divides both 16 and 24.",
    status: "completed",
    count: 1,
    recheckOffsetDays: 1,
  },
  {
    studentCode: "S5",
    grade_level: "Class 6",
    topic: "LCM & HCF",
    extracted_problem: "\\text{Find the LCM of } 12 \\text{ and } 16",
    student_steps: ["12 = 2 \\times 2 \\times 3", "16 = 2 \\times 2 \\times 4", "\\text{LCM} = 2 \\times 3 \\times 4 = 24"],
    first_wrong_step: "\\text{LCM} = 2 \\times 3 \\times 4 = 24",
    misconception_slug: "drops_repeated_prime_power",
    misconception_label: "Drops prime power",
    friendly_summary: "Check the highest power of 2 in 16 before multiplying.",
    status: "proving",
    count: 1,
  },

  // Class 7 — Fractions
  {
    studentCode: "S7",
    grade_level: "Class 7",
    topic: "Fractions",
    extracted_problem: "\\frac{1}{2} + \\frac{1}{3}",
    student_steps: ["\\frac{1}{2} + \\frac{1}{3}", "= \\frac{1 + 1}{2 + 3}", "= \\frac{2}{5}"],
    first_wrong_step: "= \\frac{1 + 1}{2 + 3}",
    misconception_slug: "adds_bottoms",
    misconception_label: "Adds bottoms",
    friendly_summary: "You added both tops and bottoms—halves and thirds need a common slice size first!",
    status: "completed",
    count: 3,
    recheckOffsetDays: 3,
    practice_problem: "Compute $\\frac{1}{4} + \\frac{2}{3}$.",
    practice_canonical_answer: "11/12",
    practice_answer_type: "rational",
  },
  {
    studentCode: "S8",
    grade_level: "Class 7",
    topic: "Fractions",
    extracted_problem: "\\frac{2}{5} + \\frac{1}{4}",
    student_steps: ["\\frac{2}{5} + \\frac{1}{4}", "= \\frac{2 + 1}{5 + 4} = \\frac{3}{9}"],
    first_wrong_step: "= \\frac{2 + 1}{5 + 4} = \\frac{3}{9}",
    misconception_slug: "adds_bottoms",
    misconception_label: "Adds bottoms",
    friendly_summary: "Adding denominators changed the unit size instead of finding twentieths.",
    status: "completed",
    count: 2,
    recheckOffsetDays: 2,
  },
  {
    studentCode: "S9",
    grade_level: "Class 7",
    topic: "Fractions",
    extracted_problem: "\\frac{3}{4} + \\frac{1}{8}",
    student_steps: ["\\text{Common denominator } = 8", "\\frac{3 + 1}{8} = \\frac{4}{8}"],
    first_wrong_step: "\\frac{3 + 1}{8} = \\frac{4}{8}",
    misconception_slug: "unscaled_numerator",
    misconception_label: "Skips numerator scale",
    friendly_summary: "Nice job picking 8 as the denominator! Remember to scale 3/4 to 6/8 as well.",
    status: "teaching",
    count: 2,
  },
  {
    studentCode: "S10",
    grade_level: "Class 7",
    topic: "Fractions",
    extracted_problem: "\\frac{2}{3} \\div \\frac{1}{4}",
    student_steps: ["\\frac{2}{3} \\div \\frac{1}{4}", "= \\frac{3}{2} \\times \\frac{1}{4} = \\frac{3}{8}"],
    first_wrong_step: "= \\frac{3}{2} \\times \\frac{1}{4} = \\frac{3}{8}",
    misconception_slug: "flips_dividend_fraction",
    misconception_label: "Flips first fraction",
    friendly_summary: "When dividing fractions, keep the first fraction and take the reciprocal of the divisor.",
    status: "completed",
    count: 1,
    recheckOffsetDays: 3,
  },
  {
    studentCode: "S11",
    grade_level: "Class 7",
    topic: "Fractions",
    extracted_problem: "\\frac{1}{3} + \\frac{1}{6}",
    student_steps: ["\\frac{1 + 1}{3 + 6} = \\frac{2}{9}"],
    first_wrong_step: "\\frac{1 + 1}{3 + 6} = \\frac{2}{9}",
    misconception_slug: "adds_bottoms",
    misconception_label: "Adds bottoms",
    friendly_summary: "Convert 1/3 into sixths before adding numerators.",
    status: "teaching",
    count: 1,
  },

  // Class 8 — Linear Equations
  {
    studentCode: "S13",
    grade_level: "Class 8",
    topic: "Linear Equations",
    extracted_problem: "2x + 7 = 15",
    student_steps: ["2x + 7 = 15", "2x = 15 + 7", "2x = 22 \\implies x = 11"],
    first_wrong_step: "2x = 15 + 7",
    misconception_slug: "sign_flip_on_transpose",
    misconception_label: "Sign flip on transpose",
    friendly_summary: "Moving +7 across the equals sign means subtracting 7 from both sides.",
    status: "completed",
    count: 3,
    recheckOffsetDays: 3,
  },
  {
    studentCode: "S14",
    grade_level: "Class 8",
    topic: "Linear Equations",
    extracted_problem: "3x - 5 = 10",
    student_steps: ["3x = 10 - 5", "x = \\frac{5}{3}"],
    first_wrong_step: "3x = 10 - 5",
    misconception_slug: "sign_flip_on_transpose",
    misconception_label: "Sign flip on transpose",
    friendly_summary: "Adding 5 to both sides cancels -5 on the left.",
    status: "teaching",
    count: 2,
  },

  // Class 9 — Algebraic Identities
  {
    studentCode: "S17",
    grade_level: "Class 9",
    topic: "Algebraic Identities",
    extracted_problem: "\\text{Expand } (x + 3)^2",
    student_steps: ["(x + 3)^2", "= x^2 + 3^2", "= x^2 + 9"],
    first_wrong_step: "= x^2 + 3^2",
    misconception_slug: "drops_middle_term",
    misconception_label: "Drops 2ab term",
    friendly_summary: "Squaring a binomial means multiplying (x + 3)(x + 3), which creates a middle 6x term!",
    status: "completed",
    count: 3,
    recheckOffsetDays: 3,
    practice_problem: "Expand $(x + 5)^2$.",
    practice_canonical_answer: "x^2 + 10x + 25",
    practice_answer_type: "algebraic",
  },
  {
    studentCode: "S18",
    grade_level: "Class 9",
    topic: "Algebraic Identities",
    extracted_problem: "\\text{Expand } (2a + 1)^2",
    student_steps: ["(2a + 1)^2 = 4a^2 + 1"],
    first_wrong_step: "(2a + 1)^2 = 4a^2 + 1",
    misconception_slug: "drops_middle_term",
    misconception_label: "Drops 2ab term",
    friendly_summary: "Don't forget the cross-product term 2(2a)(1) = 4a.",
    status: "completed",
    count: 2,
    recheckOffsetDays: 2,
  },
  {
    studentCode: "S19",
    grade_level: "Class 9",
    topic: "Algebraic Identities",
    extracted_problem: "\\text{Expand } (x - 4)^2",
    student_steps: ["(x - 4)^2 = x^2 - 8x - 16"],
    first_wrong_step: "(x - 4)^2 = x^2 - 8x - 16",
    misconception_slug: "negative_square_sign_error",
    misconception_label: "Negative square sign",
    friendly_summary: "Great 2ab term (-8x)! Check the sign of (-4) × (-4) at the end.",
    status: "teaching",
    count: 2,
  },
  {
    studentCode: "S20",
    grade_level: "Class 9",
    topic: "Algebraic Identities",
    extracted_problem: "\\text{Expand } (y + 6)^2",
    student_steps: ["(y + 6)^2 = y^2 + 36"],
    first_wrong_step: "(y + 6)^2 = y^2 + 36",
    misconception_slug: "drops_middle_term",
    misconception_label: "Drops 2ab term",
    friendly_summary: "Area of a (y + 6) square has two 6y rectangles alongside y² and 36.",
    status: "completed",
    count: 1,
    recheckOffsetDays: 3,
  },

  // Class 10 — Trigonometry & Quadratic Equations
  {
    studentCode: "S23",
    grade_level: "Class 10",
    topic: "Trigonometry",
    extracted_problem: "\\text{Evaluate } \\sin(30^\\circ) + \\sin(60^\\circ)",
    student_steps: ["\\sin(30^\\circ) + \\sin(60^\\circ)", "= \\sin(30^\\circ + 60^\\circ)", "= \\sin(90^\\circ) = 1"],
    first_wrong_step: "= \\sin(30^\\circ + 60^\\circ)",
    misconception_slug: "distributes_trig_function",
    misconception_label: "Distributes trig linearly",
    friendly_summary: "sin is a ratio of triangle sides, not multiplication—evaluate sin(30°) and sin(60°) first!",
    status: "completed",
    count: 3,
    recheckOffsetDays: 3,
  },
  {
    studentCode: "S24",
    grade_level: "Class 10",
    topic: "Trigonometry",
    extracted_problem: "\\text{Evaluate } \\cos(60^\\circ) + \\cos(30^\\circ)",
    student_steps: ["\\cos(60^\\circ + 30^\\circ) = \\cos(90^\\circ) = 0"],
    first_wrong_step: "\\cos(60^\\circ + 30^\\circ) = \\cos(90^\\circ) = 0",
    misconception_slug: "distributes_trig_function",
    misconception_label: "Distributes trig linearly",
    friendly_summary: "Substitute the standard ratio values before adding.",
    status: "completed",
    count: 2,
    recheckOffsetDays: 2,
  },
  {
    studentCode: "S25",
    grade_level: "Class 10",
    topic: "Trigonometry",
    extracted_problem: "\\text{Evaluate } \\sin(30^\\circ)",
    student_steps: ["\\sin(30^\\circ) = \\frac{\\sqrt{3}}{2}"],
    first_wrong_step: "\\sin(30^\\circ) = \\frac{\\sqrt{3}}{2}",
    misconception_slug: "swaps_sin_cos_values",
    misconception_label: "Swaps sin & cos",
    friendly_summary: "You used cos(30°)! As the angle grows from 0° to 90°, sin increases from 0 to 1.",
    status: "teaching",
    count: 2,
  },
  {
    studentCode: "S26",
    grade_level: "Class 10",
    topic: "Quadratic Equations",
    extracted_problem: "\\text{Solve } x^2 - 5x + 6 = 0",
    student_steps: ["(x - 2)(x - 3) = 0", "x = -2, -3"],
    first_wrong_step: "x = -2, -3",
    misconception_slug: "factor_root_sign_error",
    misconception_label: "Factor-to-root sign",
    friendly_summary: "Great factoring! Set x - 2 = 0 to see which value makes the bracket zero.",
    status: "completed",
    count: 2,
    recheckOffsetDays: 3,
  },
  {
    studentCode: "S27",
    grade_level: "Class 10",
    topic: "Quadratic Equations",
    extracted_problem: "\\text{Solve } x^2 = 9",
    student_steps: ["x^2 = 9", "x = 3"],
    first_wrong_step: "x = 3",
    misconception_slug: "drops_negative_root",
    misconception_label: "Drops negative root",
    friendly_summary: "3 works, and check whether (-3)² also equals 9!",
    status: "proving",
    count: 3,
  },
  {
    studentCode: "S28",
    grade_level: "Class 10",
    topic: "Trigonometry",
    extracted_problem: "\\text{Simplify } \\sin(45^\\circ) + \\sin(45^\\circ)",
    student_steps: ["\\sin(45^\\circ + 45^\\circ) = \\sin(90^\\circ) = 1"],
    first_wrong_step: "\\sin(45^\\circ + 45^\\circ) = \\sin(90^\\circ) = 1",
    misconception_slug: "distributes_trig_function",
    misconception_label: "Distributes trig linearly",
    friendly_summary: "Each sin(45°) is 1/√2, so adding two of them gives √2 ≈ 1.414, not 1.",
    status: "teaching",
    count: 1,
  },
];

export async function runSeed(client: PrismaClient = prisma) {
  if (process.env.NODE_ENV === "production" && process.env.ALLOW_DEMO_SEED !== "true") {
    throw new Error(
      "Refusing to run demo seed in production. Set ALLOW_DEMO_SEED=true only if you explicitly intend to seed demo accounts.",
    );
  }

  const existingUsers = await client.user.count();
  if (existingUsers > 0 && process.env.SEED_RESET !== "true") {
    throw new Error(
      `Refusing to wipe non-empty database (${existingUsers} existing user(s)). Set SEED_RESET=true to confirm destructive reset.`,
    );
  }

  const envTeacherPassword = process.env.DEMO_TEACHER_PASSWORD?.trim();
  const envStudentPassword = process.env.DEMO_STUDENT_PASSWORD?.trim();
  const generatedTeacher = !envTeacherPassword;
  const generatedStudent = !envStudentPassword;

  const teacherPassword = envTeacherPassword || crypto.randomBytes(12).toString("base64url");
  const studentPassword = envStudentPassword || crypto.randomBytes(12).toString("base64url");

  if (generatedTeacher || generatedStudent) {
    const parts: string[] = [];
    if (generatedTeacher) parts.push(`teacher(teacher@pocketmaster.edu)=${teacherPassword}`);
    if (generatedStudent) parts.push(`students(S1-S28)=${studentPassword}`);
    console.log(`[seed:demo] Generated one-time demo passwords: ${parts.join(" | ")}`);
  }

  await client.notebookStep.deleteMany();
  await client.notebookProblem.deleteMany();
  await client.practiceQuestion.deleteMany();
  await client.practiceSet.deleteMany();
  await client.message.deleteMany();
  await client.session.deleteMany();
  await client.account.deleteMany();
  await client.classroom.deleteMany();
  await client.user.deleteMany();

  const [teacherHash, studentHash] = await Promise.all([
    hashPassword(teacherPassword),
    hashPassword(studentPassword),
  ]);

  // Teacher user + Demo Classroom (seeded students belong to T1's demo classroom)
  const teacherUser = await client.user.create({
    data: {
      code: "T1",
      name: "Mrs. Sunita Kulkarni (Synthetic Teacher)",
      email: "teacher@pocketmaster.edu",
      password_hash: teacherHash,
      role: "teacher",
      class_name: "All Classes",
      preferred_language: "en",
    },
  });

  const demoClassroom = await client.classroom.create({
    data: {
      name: "Demo Class 6–10",
      join_code: "DEMO26",
      teacher_id: teacherUser.id,
    },
  });

  const userMap = new Map<string, string>();
  for (const s of STUDENTS) {
    const created = await client.user.create({
      data: {
        code: s.code,
        name: s.code === "S24" ? "Aanya Chatterjee (Synthetic)" : s.name,
        email: `${s.code.toLowerCase()}@pocketmaster.edu`,
        password_hash: studentHash,
        role: "student",
        class_name: s.class_name,
        preferred_language: s.preferred_language,
        classroom_id: demoClassroom.id,
      },
    });
    userMap.set(s.code, created.id);
  }

  const now = Date.now();
  let createdSessions = 0;

  for (const spec of SESSION_SPECS) {
    const studentId = userMap.get(spec.studentCode);
    if (!studentId) continue;

    for (let i = 0; i < spec.count; i++) {
      const isLatest = i === spec.count - 1;
      const status = isLatest ? spec.status : "completed";
      const createdAt = new Date(now - (spec.count - i) * 18 * 60 * 60 * 1000);
      // Make the earliest completed session due RIGHT NOW so playable 3-day rechecks are live immediately!
      const recheckDue =
        status === "completed"
          ? i === 0
            ? new Date(now - 2 * 60 * 60 * 1000)
            : new Date(now + (spec.recheckOffsetDays ?? 3) * 24 * 60 * 60 * 1000)
          : null;

      const session = await client.session.create({
        data: {
          student_id: studentId,
          grade_level: spec.grade_level,
          topic: spec.topic,
          image_url: null, // Strictly NULL per ADR-002 / ADR-014
          extracted_problem: spec.extracted_problem,
          student_steps_json: JSON.stringify(spec.student_steps),
          first_wrong_step: spec.first_wrong_step,
          misconception_slug: spec.misconception_slug,
          misconception_label: spec.misconception_label,
          friendly_summary: spec.friendly_summary,
          clarity_score: status === "completed" || status === "proving" ? 3 : 1,
          status,
          practice_problem: spec.practice_problem ?? null,
          practice_canonical_answer: spec.practice_canonical_answer ?? null,
          practice_answer_type: spec.practice_answer_type ?? null,
          practice_attempts: status === "completed" ? 1 : 0,
          recheck_due_at: recheckDue,
          created_at: createdAt,
        },
      });

      await client.message.createMany({
        data: [
          {
            session_id: session.id,
            sender: "ai_classmate",
            content: `Wait, I tried $${spec.extracted_problem}$ and wrote $${spec.first_wrong_step}$ too! Why isn't that right?`,
            created_at: new Date(createdAt.getTime() + 1000),
          },
          ...(status === "completed" || status === "proving"
            ? [
                {
                  session_id: session.id,
                  sender: "student",
                  content: `Because that rule changes the meaning of the terms—let me show you step by step why it fails on a concrete example.`,
                  created_at: new Date(createdAt.getTime() + 25000),
                },
                {
                  session_id: session.id,
                  sender: "ai_classmate",
                  content: `Ohh, that clicks now! Thank you for teaching me why my shortcut broke—I'm ready for you to prove it on a fresh problem!`,
                  created_at: new Date(createdAt.getTime() + 45000),
                },
              ]
            : []),
        ],
      });

      createdSessions += 1;
    }
  }

  // Seed realistic resumable & solved Interactive Notebooks for S7 (Class 7) & S17 (Class 9)
  const s7Id = userMap.get("S7");
  const s17Id = userMap.get("S17");

  if (s17Id) {
    const nbSolved = await client.notebookProblem.create({
      data: {
        student_id: s17Id,
        grade_level: "Class 9",
        topic: "Algebraic Identities",
        difficulty: "easy",
        source_type: "chapter",
        language: "en",
        problem_prompt: "Expand $(x + 2)^2$",
        canonical_answer: "x^2 + 4x + 4",
        answer_type: "algebraic",
        hint: "Use $(a + b)^2 = a^2 + 2ab + b^2$.",
        status: "solved",
        slip_count: 0,
        solved_at: new Date(now - 3600_000),
      },
    });
    await client.notebookStep.createMany({
      data: [
        {
          notebook_id: nbSolved.id,
          step_number: 1,
          raw_input: "x^2 + 2x + 2x + 4",
          verdict: "valid_step",
          feedback: "Valid expansion—now combine the middle like terms!",
        },
        {
          notebook_id: nbSolved.id,
          step_number: 2,
          raw_input: "x^2 + 4x + 4",
          verdict: "solved",
          feedback: "Clean zero-slip mastery! Ready to level up.",
        },
      ],
    });

    const nbActive = await client.notebookProblem.create({
      data: {
        student_id: s17Id,
        grade_level: "Class 9",
        topic: "Linear Equations",
        difficulty: "medium",
        source_type: "custom",
        language: "en",
        problem_prompt: "Solve for $x$: $3(x - 2) = x + 6$",
        canonical_answer: "6",
        answer_type: "rational",
        hint: "Distribute $3$ across $(x - 2)$ first, then collect $x$ terms on one side.",
        status: "in_progress",
        slip_count: 1,
      },
    });
    await client.notebookStep.createMany({
      data: [
        {
          notebook_id: nbActive.id,
          step_number: 1,
          raw_input: "3x - 6 = x + 6",
          verdict: "valid_step",
          feedback: "Nice distribution! Next, gather the $x$ terms on the left and constants on the right.",
        },
        {
          notebook_id: nbActive.id,
          step_number: 2,
          raw_input: "2x = 0",
          verdict: "slip",
          feedback:
            "Hold on! Moving $-6$ across $=$ to the right side means ADDING $6$ to both sides—what is $6 + 6$?",
          misconception_slug: "sign_flip_on_transpose",
          misconception_label: "Sign flip on transpose",
        },
      ],
    });
  }

  if (s7Id) {
    const nbS7 = await client.notebookProblem.create({
      data: {
        student_id: s7Id,
        grade_level: "Class 7",
        topic: "Fractions",
        difficulty: "medium",
        source_type: "chapter",
        language: "en",
        problem_prompt: "Compute $\\frac{2}{3} + \\frac{1}{4}$ step by step.",
        canonical_answer: "11/12",
        answer_type: "rational",
        hint: "Rewrite both fractions with common denominator $12$ before adding numerators.",
        status: "in_progress",
        slip_count: 0,
      },
    });
    await client.notebookStep.create({
      data: {
        notebook_id: nbS7.id,
        step_number: 1,
        raw_input: "8/12 + 3/12",
        verdict: "valid_step",
        feedback: "Great common denominator! Now add the numerators over $12$.",
      },
    });
  }

  return {
    students: STUDENTS.length,
    sessions: createdSessions,
    teacherPassword,
    studentPassword,
  };
}

if (require.main === module || process.argv[1]?.endsWith("seed.ts")) {
  runSeed()
    .then((summary) => {
      console.log(
        JSON.stringify({
          level: "info",
          event: "seed_complete",
          students: summary.students,
          sessions: summary.sessions,
        }),
      );
    })
    .catch((error: unknown) => {
      console.error("Seed failed:", error);
      process.exit(1);
    })
    .finally(async () => {
      await prisma.$disconnect();
    });
}
