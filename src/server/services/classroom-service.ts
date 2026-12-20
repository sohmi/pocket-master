import crypto from "node:crypto";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { AppError } from "@/lib/errors";
import { prisma } from "@/server/db/client";

const JOIN_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // avoids 0/O/1/I ambiguity
const MAX_JOIN_CODE_ATTEMPTS = 6;

export const CreateClassroomSchema = z.object({
  name: z.string().trim().min(2, "Enter a classroom name (at least 2 characters).").max(80),
});

export const JoinClassroomSchema = z.object({
  joinCode: z.string().trim().min(4, "Enter a valid classroom join code.").max(16),
});

export interface ClassroomSummaryDto {
  id: string;
  name: string;
  join_code: string;
  teacher_id: string;
  studentCount: number;
  created_at: string;
}

function generateJoinCode(length = 6): string {
  const bytes = crypto.randomBytes(length);
  let out = "";
  for (let i = 0; i < length; i++) {
    out += JOIN_CODE_ALPHABET[bytes[i]! % JOIN_CODE_ALPHABET.length];
  }
  return out;
}

export function normalizeJoinCode(raw: string): string {
  return raw.trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
}

export async function createClassroom(params: {
  teacherId: string;
  name: string;
}): Promise<ClassroomSummaryDto> {
  const parsed = CreateClassroomSchema.parse({ name: params.name });

  const teacher = await prisma.user.findUnique({
    where: { id: params.teacherId },
    select: { id: true, role: true },
  });
  if (!teacher || teacher.role !== "teacher") {
    throw new AppError("FORBIDDEN_ROLE", "Only teachers can create classrooms.", 403);
  }

  let lastErr: unknown;
  for (let attempt = 0; attempt < MAX_JOIN_CODE_ATTEMPTS; attempt++) {
    const joinCode = generateJoinCode(6);
    try {
      const created = await prisma.classroom.create({
        data: {
          name: parsed.name,
          join_code: joinCode,
          teacher_id: teacher.id,
        },
      });
      return {
        id: created.id,
        name: created.name,
        join_code: created.join_code,
        teacher_id: created.teacher_id,
        studentCount: 0,
        created_at: created.created_at.toISOString(),
      };
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
        lastErr = err;
        continue;
      }
      throw err;
    }
  }
  throw lastErr ?? new AppError("JOIN_CODE_CONFLICT", "Could not generate a unique classroom code.", 409);
}

export async function listTeacherClassrooms(teacherId: string): Promise<ClassroomSummaryDto[]> {
  const rows = await prisma.classroom.findMany({
    where: { teacher_id: teacherId },
    orderBy: { created_at: "asc" },
    include: {
      _count: { select: { students: true } },
    },
  });

  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    join_code: r.join_code,
    teacher_id: r.teacher_id,
    studentCount: r._count.students,
    created_at: r.created_at.toISOString(),
  }));
}

export async function joinClassroomByCode(params: {
  studentId: string;
  joinCode: string;
}): Promise<{ classroom: { id: string; name: string; join_code: string } }> {
  const parsed = JoinClassroomSchema.parse({ joinCode: params.joinCode });
  const normalized = normalizeJoinCode(parsed.joinCode);

  const classroom = await prisma.classroom.findUnique({
    where: { join_code: normalized },
    select: { id: true, name: true, join_code: true },
  });
  if (!classroom) {
    throw new AppError(
      "CLASSROOM_NOT_FOUND",
      "No classroom matched that join code. Double-check the code with your teacher.",
      404,
    );
  }

  await prisma.user.update({
    where: { id: params.studentId },
    data: { classroom_id: classroom.id },
  });

  return { classroom };
}
