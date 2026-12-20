import { NextRequest } from "next/server";
import { handlers } from "@/auth";
import { createRequestId, toErrorResponse } from "@/lib/errors";
import { enforceRateLimit, getTrustedClientIp } from "@/server/guardrails/rate-limit";

export const { GET } = handlers;

export async function POST(request: NextRequest) {
  const requestId = createRequestId();
  try {
    if (request.nextUrl.pathname.includes("/callback/credentials")) {
      const clientIp = getTrustedClientIp(request.headers);
      enforceRateLimit(`login:${clientIp}`, 20);
    }
    return await handlers.POST(request);
  } catch (err) {
    return toErrorResponse(err, requestId);
  }
}
