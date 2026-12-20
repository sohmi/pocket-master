import { NextRequest, NextResponse } from "next/server";
import { createRequestId, toErrorResponse } from "@/lib/errors";
import { requireAuthenticatedUser } from "@/server/auth/require-auth";
import { enforceRateLimit } from "@/server/guardrails/rate-limit";
import {
  joinClassroomByCode,
  JoinClassroomSchema,
} from "@/server/services/classroom-service";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  const requestId = createRequestId();
  try {
    const user = await requireAuthenticatedUser();
    enforceRateLimit(`classroom_join:${user.id}`, 20);

    const body: unknown = await request.json();
    const parsed = JoinClassroomSchema.parse(body);
    const result = await joinClassroomByCode({
      studentId: user.id,
      joinCode: parsed.joinCode,
    });

    return NextResponse.json({ ...result, requestId });
  } catch (err) {
    return toErrorResponse(err, requestId);
  }
}
