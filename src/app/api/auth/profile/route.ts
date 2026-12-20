import { NextRequest, NextResponse } from "next/server";
import { createRequestId, toErrorResponse } from "@/lib/errors";
import { ProfileUpdateSchema, updateStudentProfile } from "@/server/auth/auth-service";
import { requireAuthenticatedUser } from "@/server/auth/require-auth";

export const dynamic = "force-dynamic";

export async function PATCH(request: NextRequest) {
  const requestId = createRequestId();
  try {
    const currentUser = await requireAuthenticatedUser();
    const body: unknown = await request.json();
    const parsed = ProfileUpdateSchema.parse(body);

    const updated = await updateStudentProfile(currentUser.id, parsed);
    return NextResponse.json({ user: updated, requestId });
  } catch (err) {
    return toErrorResponse(err, requestId);
  }
}
