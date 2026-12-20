import { NextRequest, NextResponse } from "next/server";
import { createRequestId, toErrorResponse } from "@/lib/errors";
import { requireTeacherUser } from "@/server/auth/require-auth";
import { enforceRateLimit } from "@/server/guardrails/rate-limit";
import {
  createClassroom,
  CreateClassroomSchema,
  listTeacherClassrooms,
} from "@/server/services/classroom-service";

export const dynamic = "force-dynamic";

export async function GET() {
  const requestId = createRequestId();
  try {
    const teacher = await requireTeacherUser();
    const classrooms = await listTeacherClassrooms(teacher.id);
    return NextResponse.json(
      { classrooms, requestId },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (err) {
    return toErrorResponse(err, requestId);
  }
}

export async function POST(request: NextRequest) {
  const requestId = createRequestId();
  try {
    const teacher = await requireTeacherUser();
    enforceRateLimit(`classroom_create:${teacher.id}`, 20);

    const body: unknown = await request.json();
    const parsed = CreateClassroomSchema.parse(body);
    const classroom = await createClassroom({
      teacherId: teacher.id,
      name: parsed.name,
    });

    return NextResponse.json({ classroom, requestId }, { status: 201 });
  } catch (err) {
    return toErrorResponse(err, requestId);
  }
}
