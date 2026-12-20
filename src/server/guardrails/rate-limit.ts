import { getEnv } from "@/lib/env";
import { AppError } from "@/lib/errors";

const WINDOW_MS = 60_000;
const CLEANUP_INTERVAL_MS = 60_000;

const buckets = new Map<string, number[]>();
const dailyAiBuckets = new Map<string, number>();

let lastCleanupAt = 0;

function isRateLimitBypassed(): boolean {
  return process.env.NODE_ENV === "test" && process.env.RATE_LIMIT_FORCE !== "true";
}

function getUtcDayKey(nowMs: number): string {
  return new Date(nowMs).toISOString().slice(0, 10);
}

/**
 * Extracts client IP strictly from the operator-configured TRUSTED_IP_HEADER
 * (e.g. "cf-connecting-ip", "x-real-ip", "x-vercel-forwarded-for").
 * Never trusts client-spoofable x-forwarded-for unless explicitly configured.
 */
export function getTrustedClientIp(headers: Headers): string {
  const headerName = getEnv().TRUSTED_IP_HEADER.trim().toLowerCase();
  if (!headerName) {
    return "local";
  }
  const raw = headers.get(headerName);
  if (!raw) {
    return "unknown";
  }
  const first = raw.split(",")[0]?.trim();
  return first && first.length > 0 ? first.slice(0, 100) : "unknown";
}

/**
 * Removes expired per-minute buckets and prior-day AI quota buckets to bound memory.
 * Returns the total number of removed map entries.
 */
export function cleanupRateLimitBuckets(nowMs = Date.now()): number {
  const cutoff = nowMs - WINDOW_MS;
  const today = getUtcDayKey(nowMs);
  let removed = 0;

  for (const [key, timestamps] of buckets.entries()) {
    const active = timestamps.filter((ts) => ts > cutoff);
    if (active.length === 0) {
      buckets.delete(key);
      removed += 1;
    } else if (active.length !== timestamps.length) {
      buckets.set(key, active);
    }
  }

  for (const key of dailyAiBuckets.keys()) {
    if (!key.endsWith(`:${today}`)) {
      dailyAiBuckets.delete(key);
      removed += 1;
    }
  }

  lastCleanupAt = nowMs;
  return removed;
}

export function getRateLimitBucketCount(): number {
  return buckets.size + dailyAiBuckets.size;
}

export function resetRateLimitBucketsForTest(): void {
  buckets.clear();
  dailyAiBuckets.clear();
  lastCleanupAt = 0;
}

export function enforceRateLimit(
  key: string,
  limitPerMinute = 60,
  nowMs = Date.now(),
): void {
  if (isRateLimitBypassed()) return;

  if (nowMs - lastCleanupAt >= CLEANUP_INTERVAL_MS || buckets.size > 500) {
    cleanupRateLimitBuckets(nowMs);
  }

  const cutoff = nowMs - WINDOW_MS;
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

/**
 * Enforces a per-user UTC-day cap on AI-backed endpoints (env AI_DAILY_LIMIT_PER_USER, default 300)
 * so a single account cannot exhaust the shared Gemini API quota.
 */
export function enforceDailyAiQuota(userId: string, nowMs = Date.now()): void {
  if (isRateLimitBypassed()) return;

  if (nowMs - lastCleanupAt >= CLEANUP_INTERVAL_MS || dailyAiBuckets.size > 500) {
    cleanupRateLimitBuckets(nowMs);
  }

  const dailyLimit = getEnv().AI_DAILY_LIMIT_PER_USER;
  const key = `${userId}:${getUtcDayKey(nowMs)}`;
  const current = dailyAiBuckets.get(key) ?? 0;

  if (current >= dailyLimit) {
    throw new AppError(
      "AI_DAILY_QUOTA_EXCEEDED",
      "You have reached today's AI practice limit. Please come back tomorrow!",
      429,
    );
  }

  dailyAiBuckets.set(key, current + 1);
}
