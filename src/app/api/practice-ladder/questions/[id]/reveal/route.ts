import { NextRequest, NextResponse } from "next/server";
import { createRequestId, toErrorResponse } from "@/lib/errors";
import { requireAuthenticatedUser } from "@/server/auth/require-auth";
import { revealPracticeSolution } from "@/server/services/practice-ladder-service";

export const dynamic = "force-dynamic";

export async function POST(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const requestId = createRequestId();
  try {
    const currentUser = await requireAuthenticatedUser();
    const { id } = await context.params;

    const result = await revealPracticeSolution({
      studentId: currentUser.id,
      questionId: id,
    });

    return NextResponse.json({ ...result, requestId });
  } catch (err) {
    return toErrorResponse(err, requestId);
  }
}
