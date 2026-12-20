import { getEnv } from "@/lib/env";
import { AppError } from "@/lib/errors";

const MAX_QUEUE_SIZE = 60;
const MAX_RETRY_AFTER_MS = 10_000;
const DEFAULT_BOOTSTRAP_TTL_MS = 24 * 60 * 60 * 1000;
const DEFAULT_BOOTSTRAP_MAX_ENTRIES = 500;

export function isRateLimitError(err: unknown): boolean {
  if (err && typeof err === "object" && "status" in err && (err as { status?: number }).status === 429) {
    return true;
  }
  const msg = err instanceof Error ? err.message : String(err);
  return /429|RESOURCE_EXHAUSTED|quota|rate.?limit/i.test(msg);
}

export function extractRetryAfterMs(err: unknown): number | null {
  if (err && typeof err === "object") {
    const obj = err as {
      retryAfterSeconds?: unknown;
      headers?: { get?: (name: string) => string | null } | Record<string, string>;
      response?: { headers?: { get?: (name: string) => string | null } };
    };
    if (typeof obj.retryAfterSeconds === "number" && Number.isFinite(obj.retryAfterSeconds) && obj.retryAfterSeconds > 0) {
      return Math.min(MAX_RETRY_AFTER_MS, Math.round(obj.retryAfterSeconds * 1000));
    }
    const headerVal =
      (typeof obj.headers?.get === "function"
        ? obj.headers.get("retry-after")
        : obj.headers && typeof obj.headers === "object"
          ? (obj.headers as Record<string, string>)["retry-after"]
          : undefined) ??
      (typeof obj.response?.headers?.get === "function"
        ? obj.response.headers.get("retry-after")
        : undefined);
    if (headerVal) {
      const secs = Number(headerVal);
      if (Number.isFinite(secs) && secs > 0) {
        return Math.min(MAX_RETRY_AFTER_MS, Math.round(secs * 1000));
      }
      const parsedDate = Date.parse(headerVal);
      if (!Number.isNaN(parsedDate)) {
        const delta = parsedDate - Date.now();
        if (delta > 0) {
          return Math.min(MAX_RETRY_AFTER_MS, delta);
        }
      }
    }
  }
  const msg = err instanceof Error ? err.message : String(err);
  const match = msg.match(/retry[- ]after[:\s]+(\d+(?:\.\d+)?)\s*s?/i);
  if (match?.[1]) {
    const secs = Number(match[1]);
    if (Number.isFinite(secs) && secs > 0) {
      return Math.min(MAX_RETRY_AFTER_MS, Math.round(secs * 1000));
    }
  }
  return null;
}

/**
 * Small in-process concurrency limiter with a bounded FIFO queue.
 */
export function createConcurrencyLimiter(maxConcurrency: number, maxQueue = MAX_QUEUE_SIZE) {
  const limit = Math.max(1, Math.floor(maxConcurrency));
  let active = 0;
  const queue: Array<() => void> = [];

  const release = () => {
    active = Math.max(0, active - 1);
    const next = queue.shift();
    if (next) {
      next();
    }
  };

  return async function runLimited<T>(fn: () => Promise<T>): Promise<T> {
    if (active >= limit) {
      if (queue.length >= maxQueue) {
        throw new AppError(
          "AI_RATE_LIMITED",
          "The checker is busy right now—please retry in a few seconds.",
          429,
        );
      }
      await new Promise<void>((resolve) => {
        queue.push(resolve);
      });
    }
    active += 1;
    try {
      return await fn();
    } finally {
      release();
    }
  };
}

let cachedLimiterLimit = 0;
let sharedLimiter: (<T>(fn: () => Promise<T>) => Promise<T>) | null = null;

export async function runWithGeminiConcurrency<T>(fn: () => Promise<T>): Promise<T> {
  const maxConcurrency = getEnv().GEMINI_MAX_CONCURRENCY;
  if (!sharedLimiter || cachedLimiterLimit !== maxConcurrency) {
    sharedLimiter = createConcurrencyLimiter(maxConcurrency);
    cachedLimiterLimit = maxConcurrency;
  }
  return sharedLimiter(fn);
}

function defaultSleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Retries 429 / quota errors with exponential backoff + jitter (respecting Retry-After when present),
 * max 2 retries, then surfaces AppError("AI_RATE_LIMITED", ..., 429).
 * Non-429 errors are rethrown immediately without consuming rate-limit retries.
 */
export async function runWithRateLimitBackoff<T>(
  fn: () => Promise<T>,
  options?: {
    maxRetries?: number;
    baseDelayMs?: number;
    sleepFn?: (ms: number) => Promise<void>;
  },
): Promise<T> {
  const maxRetries = options?.maxRetries ?? 2;
  const baseDelayMs = options?.baseDelayMs ?? 350;
  const sleepFn = options?.sleepFn ?? defaultSleep;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      if (!isRateLimitError(err)) {
        throw err;
      }
      if (attempt >= maxRetries) {
        throw new AppError(
          "AI_RATE_LIMITED",
          "Gemini API rate limit reached. Wait a few seconds and retry.",
          429,
        );
      }
      const retryAfterMs = extractRetryAfterMs(err);
      const jitter = Math.floor(Math.random() * Math.max(25, Math.floor(baseDelayMs / 2)));
      const delayMs = retryAfterMs ?? baseDelayMs * Math.pow(2, attempt) + jitter;
      await sleepFn(delayMs);
    }
  }

  throw new AppError(
    "AI_RATE_LIMITED",
    "Gemini API rate limit reached. Wait a few seconds and retry.",
    429,
  );
}

export interface BootstrapCache<T> {
  buildKey: (rawPrompt: string, grade: string, language: string) => string;
  get: (key: string, nowMs?: number) => T | undefined;
  set: (key: string, value: T, nowMs?: number) => void;
  clear: () => void;
  size: () => number;
}

/**
 * Bounded 24-hour in-memory cache for problem bootstrapping keyed on normalized prompt + grade + language.
 */
export function createBootstrapCache<T>(options?: {
  ttlMs?: number;
  maxEntries?: number;
}): BootstrapCache<T> {
  const ttlMs = options?.ttlMs ?? DEFAULT_BOOTSTRAP_TTL_MS;
  const maxEntries = Math.max(1, options?.maxEntries ?? DEFAULT_BOOTSTRAP_MAX_ENTRIES);
  const store = new Map<string, { value: T; expiresAt: number }>();

  const buildKey = (rawPrompt: string, grade: string, language: string): string => {
    const normPrompt = rawPrompt.trim().toLowerCase().replace(/\s+/g, " ");
    const normGrade = grade.trim().toLowerCase();
    const normLang = language.trim().toLowerCase();
    return `${normLang}|${normGrade}|${normPrompt}`;
  };

  const get = (key: string, nowMs = Date.now()): T | undefined => {
    const entry = store.get(key);
    if (!entry) return undefined;
    if (nowMs >= entry.expiresAt) {
      store.delete(key);
      return undefined;
    }
    return entry.value;
  };

  const set = (key: string, value: T, nowMs = Date.now()): void => {
    if (store.has(key)) {
      store.delete(key);
    } else if (store.size >= maxEntries) {
      const oldestKey = store.keys().next().value;
      if (oldestKey !== undefined) {
        store.delete(oldestKey);
      }
    }
    store.set(key, { value, expiresAt: nowMs + ttlMs });
  };

  const clear = (): void => {
    store.clear();
  };

  const size = (): number => store.size;

  return { buildKey, get, set, clear, size };
}
