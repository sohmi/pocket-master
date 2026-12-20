import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { logEvent } from "./logger";

export class AppError extends Error {
  public readonly code: string;
  public readonly status: number;

  constructor(code: string, message: string, status = 400) {
    super(message);
    this.name = "AppError";
    this.code = code;
    this.status = status;
  }
}

export function createRequestId(): string {
  return `req_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export function toErrorResponse(error: unknown, requestId = createRequestId()): NextResponse {
  if (error instanceof AppError) {
    logEvent("warn", "api_app_error", {
      requestId,
      code: error.code,
      status: error.status,
      message: error.message,
    });
    return NextResponse.json(
      {
        error: {
          code: error.code,
          message: error.message,
          requestId,
        },
      },
      { status: error.status },
    );
  }

  if (error instanceof ZodError) {
    const detail = error.issues.map((i) => `${i.path.join(".") || "body"}: ${i.message}`).join("; ");
    logEvent("warn", "api_validation_error", { requestId, detail });
    return NextResponse.json(
      {
        error: {
          code: "VALIDATION_ERROR",
          message: detail,
          requestId,
        },
      },
      { status: 400 },
    );
  }

  const message = error instanceof Error ? error.message : "Unexpected server error";
  logEvent("error", "api_unhandled_error", { requestId, message });
  return NextResponse.json(
    {
      error: {
        code: "INTERNAL_ERROR",
        message: "Something went wrong while processing your request. Please try again.",
        requestId,
      },
    },
    { status: 500 },
  );
}
