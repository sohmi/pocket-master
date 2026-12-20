import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createRequestId, toErrorResponse } from "@/lib/errors";
import { requireAuthenticatedUser } from "@/server/auth/require-auth";
import { enforceRateLimit } from "@/server/guardrails/rate-limit";
import {
  createNotebookFromRecheck,
  createNotebookProblem,
} from "@/server/services/notebook-service";
import { SupportedLanguageSchema } from "@/server/validation/schemas";

export const dynamic = "force-dynamic";

const CreateNotebookJsonSchema = z.object({
  rawPrompt: z.string().max(1200).optional(),
  gradeHint: z.string().max(20).optional(),
  topicHint: z.string().max(60).optional(),
  difficultyHint: z.enum(["easy", "medium", "hard", "boss"]).optional(),
  recheckSessionId: z.string().max(64).optional(),
  language: SupportedLanguageSchema,
});

export async function POST(request: NextRequest) {
  const requestId = createRequestId();
  try {
    const user = await requireAuthenticatedUser();
    const clientKey = `${user.id}:${request.headers.get("x-forwarded-for") ?? "local"}`;
    enforceRateLimit(`nb_create:${clientKey}`, 40);

    const contentType = request.headers.get("content-type") ?? "";
    if (contentType.includes("multipart/form-data")) {
      const form = await request.formData();
      const language = SupportedLanguageSchema.parse(
        String(form.get("language") ?? user.preferred_language ?? "en"),
      );
      const rawPrompt = form.get("rawPrompt") ? String(form.get("rawPrompt")).trim() : undefined;
      const imageEntry = form.get("image");

      let imageBytes: Uint8Array | undefined;
      let imageMimeType: string | undefined;
      if (imageEntry instanceof File && imageEntry.size > 0) {
        imageBytes = new Uint8Array(await imageEntry.arrayBuffer());
        imageMimeType = imageEntry.type || "image/jpeg";
      }

      const notebook = await createNotebookProblem({
        studentId: user.id,
        rawPrompt,
        gradeHint: user.class_name,
        language,
        imageBytes,
        imageMimeType,
      });

      return NextResponse.json({ notebook, requestId }, { status: 201 });
    }

    const body: unknown = await request.json();
    const parsed = CreateNotebookJsonSchema.parse(body);

    if (parsed.recheckSessionId) {
      const notebook = await createNotebookFromRecheck({
        studentId: user.id,
        sessionId: parsed.recheckSessionId,
        language: parsed.language,
      });
      return NextResponse.json({ notebook, requestId }, { status: 201 });
    }

    const notebook = await createNotebookProblem({
      studentId: user.id,
      rawPrompt: parsed.rawPrompt,
      gradeHint: parsed.gradeHint ?? user.class_name,
      topicHint: parsed.topicHint,
      difficultyHint: parsed.difficultyHint,
      language: parsed.language,
    });

    return NextResponse.json({ notebook, requestId }, { status: 201 });
  } catch (err) {
    return toErrorResponse(err, requestId);
  }
}
