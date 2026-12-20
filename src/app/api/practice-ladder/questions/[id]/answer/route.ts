import { NextRequest, NextResponse } from "next/server";
import { createRequestId, toErrorResponse } from "@/lib/errors";
import { requireAuthenticatedUser } from "@/server/auth/require-auth";
import { enforceRateLimit } from "@/server/guardrails/rate-limit";
import { submitPracticeLadderAnswer } from "@/server/services/practice-ladder-service";
import { LadderAnswerRequestSchema } from "@/server/validation/schemas";

export const dynamic = "force-dynamic";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const requestId = createRequestId();
  try {
    const currentUser = await requireAuthenticatedUser();
    const clientKey = `${currentUser.id}:${request.headers.get("x-forwarded-for") ?? "local"}`;
    enforceRateLimit(`ladder_ans:${clientKey}`, 60);

    const { id } = await context.params;
    const body: unknown = await request.json();
    const parsed = LadderAnswerRequestSchema.parse(body);

    const result = await submitPracticeLadderAnswer({
      studentId: currentUser.id,
      questionId: id,
      studentAnswer: parsed.answer,
      language: parsed.language,
    });

    return NextResponse.json({ ...result, requestId });
  } catch (err) {
    return toErrorResponse(err, requestId);
  }
}
