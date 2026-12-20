import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createRequestId, toErrorResponse } from "@/lib/errors";
import { requireAuthenticatedUser } from "@/server/auth/require-auth";
import { enforceRateLimit } from "@/server/guardrails/rate-limit";
import { submitNotebookStep } from "@/server/services/notebook-service";
import { SupportedLanguageSchema } from "@/server/validation/schemas";

export const dynamic = "force-dynamic";

const StepSubmitSchema = z.object({
  stepNumber: z.coerce.number().int().min(1).max(30),
  rawInput: z.string().trim().min(1, "Write a math step before checking.").max(240),
  language: SupportedLanguageSchema,
});

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const requestId = createRequestId();
  try {
    const user = await requireAuthenticatedUser();
    const clientKey = `${user.id}:${request.headers.get("x-forwarded-for") ?? "local"}`;
    enforceRateLimit(`nb_step:${clientKey}`, 90);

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
