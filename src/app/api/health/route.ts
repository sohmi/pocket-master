import { NextResponse } from "next/server";
import { getEnv, getModelChain } from "@/lib/env";
import { createRequestId, toErrorResponse } from "@/lib/errors";
import { prisma } from "@/server/db/client";

export const dynamic = "force-dynamic";

export async function GET() {
  const requestId = createRequestId();
  try {
    const userCount = await prisma.user.count();
    const env = getEnv();
    return NextResponse.json({
      status: "ok",
      requestId,
      database: "connected",
      seededUsers: userCount,
      aiMode: env.GEMINI_API_KEY.trim() ? "gemini_live" : "api_key_required",
      models: {
        diagnosis: getModelChain("diagnosis"),
        chat: getModelChain("chat"),
        gradingFallback: getModelChain("grading"),
      },
    });
  } catch (err) {
    return toErrorResponse(err, requestId);
  }
}
