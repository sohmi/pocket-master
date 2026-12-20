import { NextRequest, NextResponse } from "next/server";
import { createRequestId, toErrorResponse } from "@/lib/errors";
import { requireAuthenticatedUser } from "@/server/auth/require-auth";
import { enforceRateLimit } from "@/server/guardrails/rate-limit";
import {
  generateSimilarPracticeLadder,
  listStudentPracticeSets,
} from "@/server/services/practice-ladder-service";
import {
  GenerateLadderRequestSchema,
  SupportedLanguageSchema,
} from "@/server/validation/schemas";

export const dynamic = "force-dynamic";

export async function GET() {
  const requestId = createRequestId();
  try {
    const currentUser = await requireAuthenticatedUser();
    const sets = await listStudentPracticeSets(currentUser.id);
    return NextResponse.json(
      { practiceSets: sets, requestId },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (err) {
    return toErrorResponse(err, requestId);
  }
}

export async function POST(request: NextRequest) {
  const requestId = createRequestId();
  try {
    const currentUser = await requireAuthenticatedUser();
    const clientKey = `${currentUser.id}:${request.headers.get("x-forwarded-for") ?? "local"}`;
    enforceRateLimit(`ladder_gen:${clientKey}`, 30);

    const contentType = request.headers.get("content-type") ?? "";
    if (contentType.includes("multipart/form-data")) {
      const form = await request.formData();
      const language = SupportedLanguageSchema.parse(
        String(form.get("language") ?? currentUser.preferred_language ?? "en"),
      );
      const sourceQuestion = String(form.get("sourceQuestion") ?? "").trim();
      const variationSeedRaw = form.get("variationSeed");
      const variationSeed = variationSeedRaw ? Number(variationSeedRaw) : undefined;
      const imageEntry = form.get("image");

      let imageBytes: Uint8Array | undefined;
      let imageMimeType: string | undefined;
      if (imageEntry instanceof File && imageEntry.size > 0) {
        imageBytes = new Uint8Array(await imageEntry.arrayBuffer());
        imageMimeType = imageEntry.type || "image/jpeg";
      }

      const result = await generateSimilarPracticeLadder({
        studentId: currentUser.id,
        sourceQuestion,
        language,
        variationSeed: Number.isInteger(variationSeed) ? variationSeed : undefined,
        imageBytes,
        imageMimeType,
      });

      return NextResponse.json({ ...result, requestId }, { status: 201 });
    }

    const body: unknown = await request.json();
    const parsed = GenerateLadderRequestSchema.parse(body);

    const result = await generateSimilarPracticeLadder({
      studentId: currentUser.id,
      sourceQuestion: parsed.sourceQuestion,
      sourceSessionId: parsed.sourceSessionId,
      gradeLevel: parsed.gradeLevel,
      topic: parsed.topic,
      misconceptionSlug: parsed.misconceptionSlug,
      misconceptionLabel: parsed.misconceptionLabel,
      language: parsed.language,
      variationSeed: parsed.variationSeed,
    });

    return NextResponse.json({ ...result, requestId }, { status: 201 });
  } catch (err) {
    return toErrorResponse(err, requestId);
  }
}
