const REDACTED_KEYS = new Set([
  "gemini_api_key",
  "apikey",
  "auth_secret",
  "authorization",
  "token",
  "password",
  "password_hash",
  "teacherinvitecode",
  "student_id",
  "studentid",
  "name",
  "email",
  "phone",
  "imagebytes",
  "base64",
  "practice_canonical_answer",
  "canonical_answer",
]);

function sanitizeMeta(value: unknown): unknown {
  if (value === null || value === undefined) return value;
  if (Array.isArray(value)) return value.map(sanitizeMeta);
  if (typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (REDACTED_KEYS.has(k.toLowerCase())) {
        out[k] = "[REDACTED]";
      } else {
        out[k] = sanitizeMeta(v);
      }
    }
    return out;
  }
  return value;
}

export function logEvent(
  level: "info" | "warn" | "error",
  event: string,
  meta: Record<string, unknown> = {},
): void {
  if (process.env.NODE_ENV === "test" && level === "info") {
    return;
  }
  const payload = JSON.stringify({
    ts: new Date().toISOString(),
    level,
    event,
    ...(sanitizeMeta(meta) as Record<string, unknown>),
  });
  if (level === "error") {
    console.error(payload);
  } else if (level === "warn") {
    console.warn(payload);
  } else {
    console.log(payload);
  }
}
