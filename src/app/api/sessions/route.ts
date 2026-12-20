import { NextResponse } from "next/server";
import { createRequestId, toErrorResponse } from "@/lib/errors";
import { requireAuthenticatedUser } from "@/server/auth/require-auth";
import { prisma } from "@/server/db/client";
import { toClientSessionDto } from "@/server/services/session-service";

export const dynamic = "force-dynamic";

export async function GET() {
  const requestId = createRequestId();
  try {
    const currentUser = await requireAuthenticatedUser();

    // Strictly scoped to authenticated user — zero cross-student roster leakage!
    const sessions = await prisma.session.findMany({
      where: { student_id: currentUser.id },
      orderBy: { created_at: "desc" },
      take: 10,
      include: {
        student: true,
        messages: { orderBy: { created_at: "asc" } },
      },
    });

    const upcomingRechecks = sessions
      .filter((s) => s.status === "completed" && s.recheck_due_at !== null)
      .map((s) => ({
        sessionId: s.id,
        topic: s.topic,
        gradeLevel: s.grade_level,
        misconceptionLabel: s.misconception_label,
        extractedProblem: s.extracted_problem,
        recheckDueAt: s.recheck_due_at!.toISOString(),
      }));

    return NextResponse.json(
      {
        user: currentUser,
        upcomingRechecks,
        recentSessions: sessions.slice(0, 5).map(toClientSessionDto),
        requestId,
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (err) {
    return toErrorResponse(err, requestId);
  }
}
