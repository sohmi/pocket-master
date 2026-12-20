import { NextRequest, NextResponse } from "next/server";
import { createRequestId, toErrorResponse } from "@/lib/errors";
import { registerUser, RegisterInputSchema } from "@/server/auth/auth-service";
import { enforceRateLimit } from "@/server/guardrails/rate-limit";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  const requestId = createRequestId();
  try {
    const clientKey = request.headers.get("x-forwarded-for") ?? "local";
    enforceRateLimit(`register:${clientKey}`, 10);

    const body: unknown = await request.json();
    const parsed = RegisterInputSchema.parse(body);
    const user = await registerUser(parsed);

    return NextResponse.json({ user, requestId }, { status: 201 });
  } catch (err) {
    return toErrorResponse(err, requestId);
  }
}
