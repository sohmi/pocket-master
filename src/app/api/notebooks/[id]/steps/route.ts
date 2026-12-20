import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createRequestId, toErrorResponse } from "@/lib/errors";
import { requireAuthenticatedUser } from "@/server/auth/require-auth";
import { enforceDailyAiQuota, enforceRateLimit } from "@/server/guardrails/rate-limit";
import {
  disputeNotebookStep,
  submitNotebookStep,
} from "@/server/services/notebook-service";
import { SupportedLanguageSchema } from "@/server/validation/schemas";

export const dynamic = "force-dynamic";

const StepSubmitSchema = z.object({
  stepNumber: z.coerce.number().int().min(1).max(30),
  rawInput: z.string().trim().min(1, "Write a math step before checking.").max(240),
  language: SupportedLanguageSchema,
});

const StepDisputeSchema = z.object({
  stepId: z.string().trim().min(1).max(64),
});

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const requestId = createRequestId();
  try {
    const user = await requireAuthenticatedUser();
    enforceRateLimit(`nb_step:${user.id}`, 90);
    enforceDailyAiQuota(user.id);

    const { id } = await context.params;
    const body: unknown = await request.json();
    const parsed = StepSubmitSchema.parse(body);

    const result = await submitNotebookStep({
      studentId: user.id,
      notebookId: id,
      stepNumber: parsed.stepNumber,
      rawInput: parsed.rawInput,
      language: parsed.language,
    });

    return NextResponse.json({ ...result, requestId });
  } catch (err) {
    return toErrorResponse(err, requestId);
  }
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const requestId = createRequestId();
  try {
    const user = await requireAuthenticatedUser();
    enforceRateLimit(`nb_dispute:${user.id}`, 30);

    const { id } = await context.params;
    const body: unknown = await request.json();
    const parsed = StepDisputeSchema.parse(body);

    const result = await disputeNotebookStep({
      studentId: user.id,
      notebookId: id,
      stepId: parsed.stepId,
    });

    return NextResponse.json({ ...result, requestId });
  } catch (err) {
    return toErrorResponse(err, requestId);
  }
}
