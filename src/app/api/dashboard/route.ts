import { NextResponse } from "next/server";
import { createRequestId, toErrorResponse } from "@/lib/errors";
import { requireAuthenticatedUser } from "@/server/auth/require-auth";
import { getStudentDashboardData } from "@/server/services/notebook-service";

export const dynamic = "force-dynamic";

export async function GET() {
  const requestId = createRequestId();
  try {
    const user = await requireAuthenticatedUser();
    const dashboard = await getStudentDashboardData(user.id);
    return NextResponse.json(
      { dashboard, requestId },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (err) {
    return toErrorResponse(err, requestId);
  }
}
