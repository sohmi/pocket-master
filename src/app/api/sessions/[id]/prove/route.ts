import { NextRequest, NextResponse } from "next/server";
import { createRequestId, toErrorResponse } from "@/lib/errors";
import { assertSessionOwnership } from "@/server/auth/auth-service";
import { requireAuthenticatedUser } from "@/server/auth/require-auth";
import { enforceRateLimit } from "@/server/guardrails/rate-limit";
import { getSessionForClient, submitPracticeProof } from "@/server/services/session-service";
import { ProveRequestSchema } from "@/server/validation/schemas";

export const dynamic = "force-dynamic";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const requestId = createRequestId();
  try {
    const currentUser = await requireAuthenticatedUser();
    const clientKey = `${currentUser.id}:${request.headers.get("x-forwarded-for") ?? "local"}`;
    enforceRateLimit(`prove:${clientKey}`, 60);

    const { id } = await context.params;
    const existing = await getSessionForClient(id);
    assertSessionOwnership(currentUser, existing.student_id, "write");

    const body: unknown = await request.json();
    const parsed = ProveRequestSchema.parse(body);

    const result = await submitPracticeProof({
      sessionId: id,
      studentAnswer: parsed.answer,
      language: parsed.language,
    });

    return NextResponse.json({ ...result, requestId });
  } catch (err) {
    return toErrorResponse(err, requestId);
  }
}
