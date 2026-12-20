import { AppError } from "@/lib/errors";

const buckets = new Map<string, number[]>();

export function enforceRateLimit(
  key: string,
  limitPerMinute = 60,
  nowMs = Date.now(),
): void {
  if (process.env.NODE_ENV === "test") return;
  const cutoff = nowMs - 60_000;
  const prev = buckets.get(key) ?? [];
  const active = prev.filter((ts) => ts > cutoff);
  if (active.length >= limitPerMinute) {
    throw new AppError(
      "RATE_LIMITED",
      "Classmate is catching a quick breath—please wait a few seconds before sending more requests.",
      429,
    );
  }
  active.push(nowMs);
  buckets.set(key, active);
}
