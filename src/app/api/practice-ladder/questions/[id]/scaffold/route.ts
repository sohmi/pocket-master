import { NextRequest, NextResponse } from "next/server";
import { createRequestId, toErrorResponse } from "@/lib/errors";
import { requireAuthenticatedUser } from "@/server/auth/require-auth";
import { enforceRateLimit } from "@/server/guardrails/rate-limit";
import { checkScaffoldStepAnswer } from "@/server/services/practice-ladder-service";
import { ScaffoldCheckRequestSchema } from "@/server/validation/schemas";

export const dynamic = "force-dynamic";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const requestId = createRequestId();
  try {
    const currentUser = await requireAuthenticatedUser();
    enforceRateLimit(`scaffold:${currentUser.id}`, 80);

    const { id } = await context.params;
    const body: unknown = await request.json();
    const parsed = ScaffoldCheckRequestSchema.parse(body);

    const result = await checkScaffoldStepAnswer({
      studentId: currentUser.id,
      questionId: id,
      stepIndex: parsed.stepIndex,
      studentAnswer: parsed.answer,
      language: parsed.language,
    });

    return NextResponse.json({ ...result, requestId });
  } catch (err) {
    return toErrorResponse(err, requestId);
  }
}
