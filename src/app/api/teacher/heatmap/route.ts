import { NextRequest, NextResponse } from "next/server";
import { createRequestId, toErrorResponse } from "@/lib/errors";
import { requireTeacherUser } from "@/server/auth/require-auth";
import { runSeed } from "../../../../../prisma/seed";
import { prisma } from "@/server/db/client";
import { getTeacherHeatmapData } from "@/server/services/heatmap-service";
import { HeatmapQuerySchema } from "@/server/validation/schemas";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const requestId = createRequestId();
  try {
    // Strictly requires authenticated teacher role (401 unauth, 403 student)
    await requireTeacherUser();

    const count = await prisma.user.count();
    if (count === 0) {
      await runSeed(prisma);
    }

    const parsed = HeatmapQuerySchema.parse({
      grade: request.nextUrl.searchParams.get("grade") ?? "All Classes",
      topic: request.nextUrl.searchParams.get("topic") ?? "All Topics",
    });

    const data = await getTeacherHeatmapData(parsed);
    return NextResponse.json(
      { ...data, requestId },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (err) {
    return toErrorResponse(err, requestId);
  }
}
