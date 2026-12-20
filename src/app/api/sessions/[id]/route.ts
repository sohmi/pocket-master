import { NextRequest, NextResponse } from "next/server";
import { createRequestId, toErrorResponse } from "@/lib/errors";
import { assertSessionOwnership } from "@/server/auth/auth-service";
import { requireAuthenticatedUser } from "@/server/auth/require-auth";
import { getSessionForClient } from "@/server/services/session-service";

export const dynamic = "force-dynamic";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const requestId = createRequestId();
  try {
    const currentUser = await requireAuthenticatedUser();
    const { id } = await context.params;
    const session = await getSessionForClient(id);
    assertSessionOwnership(currentUser, session.student_id, "read");

    return NextResponse.json(
      { session, requestId },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (err) {
    return toErrorResponse(err, requestId);
  }
}
