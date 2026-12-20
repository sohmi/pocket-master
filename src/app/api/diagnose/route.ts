import { NextRequest, NextResponse } from "next/server";
import { createRequestId, toErrorResponse } from "@/lib/errors";
import { requireAuthenticatedUser } from "@/server/auth/require-auth";
import { enforceRateLimit } from "@/server/guardrails/rate-limit";
import { createDiagnosisSession } from "@/server/services/session-service";
import {
  DiagnoseJsonRequestSchema,
  SupportedLanguageSchema,
} from "@/server/validation/schemas";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  const requestId = createRequestId();
  try {
    const currentUser = await requireAuthenticatedUser();
    const clientKey = `${currentUser.id}:${request.headers.get("x-forwarded-for") ?? "local"}`;
    enforceRateLimit(`diagnose:${clientKey}`, 40);

    const contentType = request.headers.get("content-type") ?? "";

    if (contentType.includes("multipart/form-data")) {
      const form = await request.formData();
      const rawLang = String(form.get("language") ?? currentUser.preferred_language ?? "en");
      const language = SupportedLanguageSchema.parse(rawLang);
      const workText = form.get("workText") ? String(form.get("workText")).trim() : undefined;
      const imageEntry = form.get("image");

      let imageBytes: Uint8Array | undefined;
      let imageMimeType: string | undefined;

      if (imageEntry instanceof File && imageEntry.size > 0) {
        const buffer = await imageEntry.arrayBuffer();
        imageBytes = new Uint8Array(buffer);
        imageMimeType = imageEntry.type || "image/jpeg";
      }

      // Strictly bind studentId to authenticated user (prevents spoofing another student)
      const result = await createDiagnosisSession({
        studentId: currentUser.id,
        language,
        workText,
        imageBytes,
        imageMimeType,
      });

      return NextResponse.json({ ...result, requestId }, { status: 201 });
    }

    const body: unknown = await request.json();
    const parsed = DiagnoseJsonRequestSchema.parse(body);

    const result = await createDiagnosisSession({
      studentId: currentUser.id,
      language: parsed.language,
      workText: parsed.workText,
    });

    return NextResponse.json({ ...result, requestId }, { status: 201 });
  } catch (err) {
    return toErrorResponse(err, requestId);
  }
}
