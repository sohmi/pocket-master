import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createRequestId, toErrorResponse } from "@/lib/errors";
import { requireAuthenticatedUser } from "@/server/auth/require-auth";
import { enforceDailyAiQuota, enforceRateLimit } from "@/server/guardrails/rate-limit";
import { adaptNextNotebookProblem } from "@/server/services/notebook-service";
import { SupportedLanguageSchema } from "@/server/validation/schemas";

export const dynamic = "force-dynamic";

const NextSchema = z.object({
  language: SupportedLanguageSchema,
});

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const requestId = createRequestId();
  try {
    const user = await requireAuthenticatedUser();
    enforceRateLimit(`nb_next:${user.id}`, 40);
    enforceDailyAiQuota(user.id);

    const { id } = await context.params;
    const body: unknown = await request.json();
    const parsed = NextSchema.parse(body);

    const notebook = await adaptNextNotebookProblem({
      studentId: user.id,
      completedNotebookId: id,
      language: parsed.language,
    });

    return NextResponse.json({ notebook, requestId }, { status: 201 });
  } catch (err) {
    return toErrorResponse(err, requestId);
  }
}
