import { NextResponse } from "next/server";
import { getEnv, getModelChain } from "@/lib/env";
import { createRequestId } from "@/lib/errors";
import { prisma } from "@/server/db/client";

export const dynamic = "force-dynamic";

export async function GET() {
  const requestId = createRequestId();
  try {
    await prisma.$queryRaw`SELECT 1`;
    const env = getEnv();
    return NextResponse.json(
      {
        status: "ok",
        requestId,
        database: "ok",
        aiMode: env.GEMINI_API_KEY.trim() ? "gemini_live" : "api_key_required",
        models: {
          diagnosis: getModelChain("diagnosis"),
          chat: getModelChain("chat"),
          gradingFallback: getModelChain("grading"),
        },
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    return NextResponse.json(
      {
        status: "failed",
        requestId,
        database: "failed",
      },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
}
