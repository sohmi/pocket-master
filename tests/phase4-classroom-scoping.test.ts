import { beforeAll, describe, expect, it } from "vitest";
import { prisma } from "@/server/db/client";
import { registerUser } from "@/server/auth/auth-service";
import { getTeacherHeatmapData } from "@/server/services/heatmap-service";
import { runSeed } from "../prisma/seed";

describe("Phase 4 — Teacher Classroom Data Scoping", () => {
  beforeAll(async () => {
    process.env.SEED_RESET = "true";
    process.env.TEACHER_INVITE_CODE = "PHASE4-TEACHER-INVITE";
    await runSeed(prisma);
  });

  it("isolates Teacher A from Teacher B's students and keeps unassigned students invisible", async () => {
    const classroomMod = (await import("@/server/services/classroom-service")) as {
      createClassroom?: (params: {
        teacherId: string;
        name: string;
      }) => Promise<{ id: string; name: string; join_code: string; teacher_id: string }>;
      joinClassroomByCode?: (params: {
        studentId: string;
        joinCode: string;
      }) => Promise<{ classroom: { id: string; name: string; join_code: string } }>;
    };

    expect(typeof classroomMod.createClassroom).toBe("function");
    expect(typeof classroomMod.joinClassroomByCode).toBe("function");

    const ts = Date.now();
    const teacherA = await registerUser({
      name: "Teacher Alpha",
      email: `teacher-a-${ts}@school.edu`,
      password: "Password@123",
      role: "teacher",
      class_name: "All Classes",
      preferred_language: "en",
      teacherInviteCode: "PHASE4-TEACHER-INVITE",
    });
    const teacherB = await registerUser({
      name: "Teacher Beta",
      email: `teacher-b-${ts}@school.edu`,
      password: "Password@123",
      role: "teacher",
      class_name: "All Classes",
      preferred_language: "en",
      teacherInviteCode: "PHASE4-TEACHER-INVITE",
    });

    const classA = await classroomMod.createClassroom!({
      teacherId: teacherA.id,
      name: "Grade 9 Section A",
    });
    const classB = await classroomMod.createClassroom!({
      teacherId: teacherB.id,
      name: "Grade 9 Section B",
    });

    expect(classA.join_code).toMatch(/^[A-Z0-9]{6,10}$/);
    expect(classB.join_code).not.toBe(classA.join_code);

    // Student A joins at registration via join code; Student B joins later; Student Unassigned never joins
    const studentA = await registerUser({
      name: "Student Alpha",
      email: `stu-a-${ts}@school.edu`,
      password: "Password@123",
      role: "student",
      class_name: "Class 9",
      preferred_language: "en",
      classroomJoinCode: classA.join_code,
    } as Parameters<typeof registerUser>[0]);

    const studentB = await registerUser({
      name: "Student Beta",
      email: `stu-b-${ts}@school.edu`,
      password: "Password@123",
      role: "student",
      class_name: "Class 9",
      preferred_language: "en",
    });
    await classroomMod.joinClassroomByCode!({
      studentId: studentB.id,
      joinCode: classB.join_code,
    });

    const unassignedStudent = await registerUser({
      name: "Unassigned Student",
      email: `stu-free-${ts}@school.edu`,
      password: "Password@123",
      role: "student",
      class_name: "Class 9",
      preferred_language: "en",
    });

    // Seed a misconception session for each of the 3 students
    for (const stu of [studentA, studentB, unassignedStudent]) {
      await prisma.session.create({
        data: {
          student_id: stu.id,
          grade_level: "Class 9",
          topic: "Algebraic Identities",
          image_url: null,
          extracted_problem: "(x + 3)^2",
          first_wrong_step: "x^2 + 9",
          misconception_slug: "drops_middle_term",
          misconception_label: "Drops 2ab term",
          status: "teaching",
        },
      });
    }

    const heatmapA = await getTeacherHeatmapData({
      teacherId: teacherA.id,
      grade: "All Classes",
      topic: "All Topics",
    } as Parameters<typeof getTeacherHeatmapData>[0]);

    const heatmapB = await getTeacherHeatmapData({
      teacherId: teacherB.id,
      grade: "All Classes",
      topic: "All Topics",
    } as Parameters<typeof getTeacherHeatmapData>[0]);

    const idsA = heatmapA.rows.map((r) => r.studentId);
    const idsB = heatmapB.rows.map((r) => r.studentId);

    // Teacher A sees ONLY Student A (never Student B, never Unassigned, never seeded demo students)
    expect(idsA).toEqual([studentA.id]);
    // Teacher B sees ONLY Student B
    expect(idsB).toEqual([studentB.id]);
    // Unassigned student is invisible to both teachers and to seeded T1
    const t1 = await prisma.user.findUniqueOrThrow({ where: { code: "T1" } });
    const heatmapT1 = await getTeacherHeatmapData({
      teacherId: t1.id,
      grade: "All Classes",
      topic: "All Topics",
    } as Parameters<typeof getTeacherHeatmapData>[0]);
    expect(heatmapT1.rows.map((r) => r.studentId)).not.toContain(unassignedStudent.id);
    expect(heatmapT1.rows.length).toBe(28); // T1 sees the 28 seeded students in T1's demo classroom
  });
});
