import { NextRequest, NextResponse } from "next/server";
import { createRequestId, toErrorResponse } from "@/lib/errors";
import { assertSessionOwnership } from "@/server/auth/auth-service";
import { requireAuthenticatedUser } from "@/server/auth/require-auth";
import { enforceDailyAiQuota, enforceRateLimit } from "@/server/guardrails/rate-limit";
import { getSessionForClient, handleClassmateTurn } from "@/server/services/session-service";
import { ChatTurnRequestSchema } from "@/server/validation/schemas";

export const dynamic = "force-dynamic";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const requestId = createRequestId();
  try {
    const currentUser = await requireAuthenticatedUser();
    enforceRateLimit(`chat:${currentUser.id}`, 60);
    enforceDailyAiQuota(currentUser.id);

    const { id } = await context.params;
    const existing = await getSessionForClient(id);
    assertSessionOwnership(currentUser, existing.student_id, "write");

    const body: unknown = await request.json();
    const parsed = ChatTurnRequestSchema.parse(body);

    const result = await handleClassmateTurn({
      sessionId: id,
      studentMessage: parsed.message,
      language: parsed.language,
    });

    return NextResponse.json({ ...result, requestId });
  } catch (err) {
    return toErrorResponse(err, requestId);
  }
}
