import { getClassroomIntervention } from "@/lib/interventions";
import { prisma } from "@/server/db/client";

export interface HeatmapCellSessionDetail {
  sessionId: string;
  extractedProblem: string;
  firstWrongStep: string;
  friendlySummary: string;
  topic: string;
  gradeLevel: string;
  status: string;
  passedClassmate: boolean;
  recheckDueAt: string | null;
  createdAt: string;
}

export interface HeatmapCell {
  label: string;
  count: number;
  intensity: 0 | 1 | 2 | 3;
  latestSession: HeatmapCellSessionDetail | null;
  history: HeatmapCellSessionDetail[];
}

export interface HeatmapStudentRow {
  studentId: string;
  studentCode: string;
  studentName: string;
  className: string;
  totalErrors: number;
  completedCount: number;
  ladderStars: number;
  cells: HeatmapCell[];
}

export interface TeacherHeatmapResponse {
  filters: {
    grade: string;
    topic: string;
    availableGrades: string[];
    availableTopics: string[];
  };
  columns: string[];
  rows: HeatmapStudentRow[];
  insights: {
    mostCommon: {
      label: string;
      affectedStudents: number;
      totalStudents: number;
      totalOccurrences: number;
      summaryText: string;
    } | null;
    suggestedActivity: {
      title: string;
      activity: string;
      recheckReminder: string;
    } | null;
    scheduledRechecksCount: number;
    masteryPassRatePct: number;
  };
  generatedAt: string;
}

function sortStudentCode(a: string, b: string): number {
  const numA = Number(a.replace(/\D+/g, "")) || 0;
  const numB = Number(b.replace(/\D+/g, "")) || 0;
  if (numA !== numB) return numA - numB;
  return a.localeCompare(b);
}

export async function getTeacherHeatmapData(params: {
  teacherId: string;
  grade?: string;
  topic?: string;
}): Promise<TeacherHeatmapResponse> {
  const gradeFilter = params.grade && params.grade !== "All Classes" ? params.grade : undefined;
  const topicFilter = params.topic && params.topic !== "All Topics" ? params.topic : undefined;

  // Strictly scope analytics to students enrolled in classrooms owned by this teacher.
  // Students without a classroom or belonging to other teachers are NEVER visible.
  const ownedClassrooms = await prisma.classroom.findMany({
    where: { teacher_id: params.teacherId },
    select: { id: true },
  });
  const ownedClassroomIds = ownedClassrooms.map((c) => c.id);

  if (ownedClassroomIds.length === 0) {
    return {
      filters: {
        grade: gradeFilter ?? "All Classes",
        topic: topicFilter ?? "All Topics",
        availableGrades: ["All Classes", "Class 6", "Class 7", "Class 8", "Class 9", "Class 10"],
        availableTopics: [
          "All Topics",
          "LCM & HCF",
          "Fractions",
          "Algebraic Identities",
          "Linear Equations",
          "Quadratic Equations",
          "Trigonometry",
          "Geometry",
          "Mensuration",
        ],
      },
      columns: [],
      rows: [],
      insights: {
        mostCommon: null,
        suggestedActivity: null,
        scheduledRechecksCount: 0,
        masteryPassRatePct: 0,
      },
      generatedAt: new Date().toISOString(),
    };
  }

  const allScopedStudents = await prisma.user.findMany({
    where: {
      role: "student",
      classroom_id: { in: ownedClassroomIds },
    },
    select: {
      id: true,
      code: true,
      name: true,
      class_name: true,
    },
  });
  const allScopedStudentIds = allScopedStudents.map((s) => s.id);
  const students = gradeFilter
    ? allScopedStudents.filter((s) => s.class_name === gradeFilter)
    : [...allScopedStudents];

  const [
    sessions,
    distinctTopicRows,
    solvedPracticeQuestions,
    solvedNotebooks,
    distinctNotebookTopics,
  ] = await Promise.all([
    allScopedStudentIds.length === 0
      ? Promise.resolve([])
      : prisma.session.findMany({
          where: {
            student_id: { in: allScopedStudentIds },
            ...(gradeFilter ? { grade_level: gradeFilter } : {}),
            ...(topicFilter ? { topic: topicFilter } : {}),
          },
          orderBy: { created_at: "desc" },
          select: {
            id: true,
            student_id: true,
            grade_level: true,
            topic: true,
            extracted_problem: true,
            first_wrong_step: true,
            friendly_summary: true,
            misconception_label: true,
            status: true,
            recheck_due_at: true,
            created_at: true,
          },
        }),
    allScopedStudentIds.length === 0
      ? Promise.resolve([])
      : prisma.session.findMany({
          where: { student_id: { in: allScopedStudentIds } },
          distinct: ["topic"],
          select: { topic: true },
        }),
    allScopedStudentIds.length === 0
      ? Promise.resolve([])
      : prisma.practiceQuestion.findMany({
          where: {
            status: "solved",
            practice_set: { student_id: { in: allScopedStudentIds } },
          },
          select: {
            difficulty: true,
            practice_set: { select: { student_id: true } },
          },
        }),
    allScopedStudentIds.length === 0
      ? Promise.resolve([])
      : prisma.notebookProblem.findMany({
          where: {
            status: "solved",
            student_id: { in: allScopedStudentIds },
          },
          select: {
            student_id: true,
            difficulty: true,
            slip_count: true,
          },
        }),
    allScopedStudentIds.length === 0
      ? Promise.resolve([])
      : prisma.notebookProblem.findMany({
          where: { student_id: { in: allScopedStudentIds } },
          distinct: ["topic"],
          select: { topic: true },
        }),
  ]);

  const ladderStarsMap = new Map<string, number>();
  for (const pq of solvedPracticeQuestions) {
    const sid = pq.practice_set.student_id;
    const pts = pq.difficulty === "boss" ? 4 : pq.difficulty === "hard" ? 3 : pq.difficulty === "medium" ? 2 : 1;
    ladderStarsMap.set(sid, (ladderStarsMap.get(sid) ?? 0) + pts);
  }
  for (const nb of solvedNotebooks) {
    const basePts =
      nb.difficulty === "boss" ? 4 : nb.difficulty === "hard" ? 3 : nb.difficulty === "medium" ? 2 : 1;
    const zeroSlipBonus = nb.slip_count === 0 ? 1 : 0;
    ladderStarsMap.set(nb.student_id, (ladderStarsMap.get(nb.student_id) ?? 0) + basePts + zeroSlipBonus);
  }

  students.sort((a, b) => sortStudentCode(a.code, b.code));

  // Include scoped students whose session matched gradeFilter even if their profile class_name differed
  const scopedById = new Map(allScopedStudents.map((s) => [s.id, s]));
  const studentMap = new Map(students.map((s) => [s.id, s]));
  for (const sess of sessions) {
    if (!studentMap.has(sess.student_id)) {
      const scopedStu = scopedById.get(sess.student_id);
      if (scopedStu) {
        studentMap.set(scopedStu.id, scopedStu);
        students.push(scopedStu);
      }
    }
  }
  students.sort((a, b) => sortStudentCode(a.code, b.code));

  // Count total occurrences & distinct affected students per misconception_label
  const labelTotals = new Map<string, { count: number; students: Set<string>; topTopic: string }>();
  for (const sess of sessions) {
    const entry = labelTotals.get(sess.misconception_label) ?? {
      count: 0,
      students: new Set<string>(),
      topTopic: sess.topic,
    };
    entry.count += 1;
    entry.students.add(sess.student_id);
    labelTotals.set(sess.misconception_label, entry);
  }

  // Top 5 recurring misconception_labels
  const topLabels = [...labelTotals.entries()]
    .sort((a, b) => b[1].count - a[1].count || b[1].students.size - a[1].students.size)
    .slice(0, 5)
    .map(([label]) => label);

  // Group sessions by (student_id, misconception_label)
  const cellSessionsMap = new Map<string, HeatmapCellSessionDetail[]>();
  const studentTotalsMap = new Map<string, { total: number; completed: number }>();

  for (const sess of sessions) {
    const sStat = studentTotalsMap.get(sess.student_id) ?? { total: 0, completed: 0 };
    sStat.total += 1;
    if (sess.status === "completed") sStat.completed += 1;
    studentTotalsMap.set(sess.student_id, sStat);

    const key = `${sess.student_id}::${sess.misconception_label}`;
    const arr = cellSessionsMap.get(key) ?? [];
    arr.push({
      sessionId: sess.id,
      extractedProblem: sess.extracted_problem,
      firstWrongStep: sess.first_wrong_step,
      friendlySummary: sess.friendly_summary,
      topic: sess.topic,
      gradeLevel: sess.grade_level,
      status: sess.status,
      passedClassmate: sess.status === "completed" || sess.status === "proving",
      recheckDueAt: sess.recheck_due_at ? sess.recheck_due_at.toISOString() : null,
      createdAt: sess.created_at.toISOString(),
    });
    cellSessionsMap.set(key, arr);
  }

  // If a specific topic is selected, show students who either belong to the selected grade OR have sessions in that topic
  const relevantStudents = topicFilter
    ? students.filter((s) => (studentTotalsMap.get(s.id)?.total ?? 0) > 0 || Boolean(gradeFilter))
    : students;

  const rows: HeatmapStudentRow[] = relevantStudents.map((stu) => {
    const stat = studentTotalsMap.get(stu.id) ?? { total: 0, completed: 0 };
    const cells: HeatmapCell[] = topLabels.map((label) => {
      const history = cellSessionsMap.get(`${stu.id}::${label}`) ?? [];
      const count = history.length;
      const intensity: 0 | 1 | 2 | 3 =
        count === 0 ? 0 : count === 1 ? 1 : count === 2 ? 2 : 3;
      return {
        label,
        count,
        intensity,
        latestSession: history[0] ?? null,
        history,
      };
    });

    return {
      studentId: stu.id,
      studentCode: stu.code,
      studentName: stu.name,
      className: stu.class_name,
      totalErrors: stat.total,
      completedCount: stat.completed,
      ladderStars: ladderStarsMap.get(stu.id) ?? 0,
      cells,
    };
  });

  const topEntry =
    topLabels.length > 0 ? ([topLabels[0]!, labelTotals.get(topLabels[0]!)!] as const) : null;

  const scheduledRechecksCount = sessions.filter(
    (s) => s.status === "completed" && s.recheck_due_at !== null,
  ).length;

  const completedSessions = sessions.filter((s) => s.status === "completed").length;
  const masteryPassRatePct =
    sessions.length > 0 ? Math.round((completedSessions / sessions.length) * 100) : 0;

  const totalCohort = Math.max(relevantStudents.length, topEntry?.[1].students.size ?? 0);

  const mostCommon = topEntry
    ? {
        label: topEntry[0],
        affectedStudents: topEntry[1].students.size,
        totalStudents: totalCohort,
        totalOccurrences: topEntry[1].count,
        summaryText: `${topEntry[0]} — ${topEntry[1].students.size} of ${totalCohort} students`,
      }
    : null;

  const intervention = topEntry
    ? getClassroomIntervention(topEntry[0], topicFilter ?? topEntry[1].topTopic)
    : null;

  const distinctTopics = [
    ...distinctTopicRows.map((m) => m.topic),
    ...distinctNotebookTopics.map((m) => m.topic),
  ].sort();
  const availableTopics = [
    "All Topics",
    ...new Set([
      "LCM & HCF",
      "Fractions",
      "Algebraic Identities",
      "Linear Equations",
      "Quadratic Equations",
      "Trigonometry",
      "Geometry",
      "Mensuration",
      ...distinctTopics,
    ]),
  ];

  return {
    filters: {
      grade: gradeFilter ?? "All Classes",
      topic: topicFilter ?? "All Topics",
      availableGrades: ["All Classes", "Class 6", "Class 7", "Class 8", "Class 9", "Class 10"],
      availableTopics,
    },
    columns: topLabels,
    rows,
    insights: {
      mostCommon,
      suggestedActivity: intervention
        ? {
            title: intervention.title,
            activity: intervention.activity,
            recheckReminder: `3-Day Spaced Recheck: ${scheduledRechecksCount} mastery recheck(s) queued automatically — project 1 quick exit-ticket question in 72 hours to lock retention.`,
          }
        : null,
      scheduledRechecksCount,
      masteryPassRatePct,
    },
    generatedAt: new Date().toISOString(),
  };
}
