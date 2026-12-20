import fs from "node:fs";
import path from "node:path";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { getEnv } from "@/lib/env";
import { prisma } from "@/server/db/client";
import {
  authenticateCredentials,
  registerUser,
  upsertGoogleOAuthUser,
} from "@/server/auth/auth-service";
import { runSeed } from "../prisma/seed";

function collectSourceFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...collectSourceFiles(full));
    } else if (/\.(ts|tsx|js|jsx|mjs|cjs)$/.test(entry.name)) {
      out.push(full);
    }
  }
  return out;
}

describe("Phase 0 — Security Blockers", () => {
  const savedEnv = { ...process.env };

  beforeAll(async () => {
    // Ensure a baseline seeded DB exists for non-seed tests; once 0.1 lands, SEED_RESET=true is required
    process.env.SEED_RESET = "true";
    await runSeed(prisma);
  });

  afterEach(() => {
    for (const key of Object.keys(process.env)) {
      if (!(key in savedEnv)) {
        delete process.env[key];
      }
    }
    Object.assign(process.env, savedEnv);
  });

  describe("0.1 Seed safety and non-hardcoded demo passwords", () => {
    it("refuses to run in production without ALLOW_DEMO_SEED=true", async () => {
      (process.env as Record<string, string | undefined>).NODE_ENV = "production";
      delete process.env.ALLOW_DEMO_SEED;
      process.env.SEED_RESET = "true";

      await expect(runSeed(prisma)).rejects.toThrow(/ALLOW_DEMO_SEED|production/i);
    });

    it("refuses to wipe a non-empty DB without SEED_RESET=true", async () => {
      (process.env as Record<string, string | undefined>).NODE_ENV = "test";
      delete process.env.SEED_RESET;

      const userCountBefore = await prisma.user.count();
      expect(userCountBefore).toBeGreaterThan(0);

      await expect(runSeed(prisma)).rejects.toThrow(/SEED_RESET/i);
      expect(await prisma.user.count()).toBe(userCountBefore);
    });

    it("does not seed the old hardcoded Teacher@123 / Student@123 passwords when demo env vars are unset", async () => {
      (process.env as Record<string, string | undefined>).NODE_ENV = "test";
      process.env.SEED_RESET = "true";
      delete process.env.DEMO_TEACHER_PASSWORD;
      delete process.env.DEMO_STUDENT_PASSWORD;

      await runSeed(prisma);

      const oldTeacherLogin = await authenticateCredentials("teacher@pocketmaster.edu", "Teacher@123");
      const oldStudentLogin = await authenticateCredentials("S7", "Student@123");
      expect(oldTeacherLogin).toBeNull();
      expect(oldStudentLogin).toBeNull();

      const readme = fs.readFileSync(path.resolve(process.cwd(), "README.md"), "utf8");
      expect(readme).not.toContain("Teacher@123");
      expect(readme).not.toContain("Student@123");
    });
  });

  describe("0.2 No auto-seeding imports under src/", () => {
    it("ensures no file under src/ imports prisma/seed", () => {
      const srcDir = path.resolve(process.cwd(), "src");
      const files = collectSourceFiles(srcDir);
      const offenders: string[] = [];

      for (const file of files) {
        const content = fs.readFileSync(file, "utf8");
        if (/prisma\/seed|runSeed/.test(content)) {
          offenders.push(path.relative(process.cwd(), file));
        }
      }

      expect(offenders).toEqual([]);
    });
  });

  describe("0.3 Fail fast on bad production config & empty TEACHER_INVITE_CODE", () => {
    it("throws when NODE_ENV=production and AUTH_SECRET is missing or shorter than 32 chars", () => {
      (process.env as Record<string, string | undefined>).NODE_ENV = "production";
      process.env.AUTH_SECRET = "";
      expect(() => getEnv()).toThrow(/AUTH_SECRET/i);

      process.env.AUTH_SECRET = "too-short-secret-1234567890";
      expect(() => getEnv()).toThrow(/AUTH_SECRET/i);

      process.env.AUTH_SECRET = "a".repeat(32);
      expect(getEnv().AUTH_SECRET).toBe("a".repeat(32));
    });

    it("keeps teacher registration disabled when TEACHER_INVITE_CODE is empty", async () => {
      process.env.TEACHER_INVITE_CODE = "";
      await expect(
        registerUser({
          name: "Unauthorized Teacher",
          email: `no-invite-${Date.now()}@example.com`,
          password: "ValidPassword@99",
          role: "teacher",
          class_name: "All Classes",
          preferred_language: "en",
          teacherInviteCode: "",
        }),
      ).rejects.toMatchObject({ status: 403, code: "INVALID_TEACHER_CODE" });
    });
  });

  describe("0.4 Login brute-force lockout", () => {
    it("locks account for 15 minutes after 5 consecutive failures, rejects correct password while locked, unlocks on expiry, and resets on success", async () => {
      const email = `lockout-${Date.now()}@example.com`;
      const correctPassword = "StrongPassword@42";
      const created = await registerUser({
        name: "Lockout Student",
        email,
        password: correctPassword,
        role: "student",
        class_name: "Class 8",
        preferred_language: "en",
      });

      const t0 = new Date("2026-12-20T10:00:00.000Z");

      // 3 failures followed by a success resets the counter
      for (let i = 0; i < 3; i++) {
        const res = await authenticateCredentials(email, "WrongPassword!", t0);
        expect(res).toBeNull();
      }
      const okBeforeLock = await authenticateCredentials(email, correctPassword, t0);
      expect(okBeforeLock?.id).toBe(created.id);

      const afterReset = await prisma.user.findUniqueOrThrow({ where: { id: created.id } });
      expect((afterReset as { failed_login_count?: number }).failed_login_count).toBe(0);

      // 5 consecutive failures lock the account for 15 minutes
      for (let i = 0; i < 5; i++) {
        const res = await authenticateCredentials(email, "WrongPassword!", t0);
        expect(res).toBeNull();
      }

      const lockedRow = await prisma.user.findUniqueOrThrow({ where: { id: created.id } });
      expect((lockedRow as { failed_login_count?: number }).failed_login_count).toBe(5);
      expect((lockedRow as { locked_until?: Date | null }).locked_until).not.toBeNull();

      // Correct password during lockout still returns null (same generic failure)
      const duringLock = await authenticateCredentials(
        email,
        correctPassword,
        new Date(t0.getTime() + 5 * 60 * 1000),
      );
      expect(duringLock).toBeNull();

      // After 15 minutes + 1s, lock expires and correct password succeeds & resets counter
      const afterLock = await authenticateCredentials(
        email,
        correctPassword,
        new Date(t0.getTime() + 15 * 60 * 1000 + 1000),
      );
      expect(afterLock?.id).toBe(created.id);

      const unlockedRow = await prisma.user.findUniqueOrThrow({ where: { id: created.id } });
      expect((unlockedRow as { failed_login_count?: number }).failed_login_count).toBe(0);
      expect((unlockedRow as { locked_until?: Date | null }).locked_until).toBeNull();
    });
  });

  describe("0.5 Pre-registration Google account takeover prevention", () => {
    it("clears attacker password_hash when victim later signs in with Google on the same email", async () => {
      const victimEmail = `victim-${Date.now()}@example.com`;
      const attackerPassword = "AttackerPassword@99";

      const attackerRegistered = await registerUser({
        name: "Attacker Pre-Reg",
        email: victimEmail,
        password: attackerPassword,
        role: "student",
        class_name: "Class 9",
        preferred_language: "en",
      });

      // Attacker can log in before Google proves ownership
      expect(await authenticateCredentials(victimEmail, attackerPassword)).not.toBeNull();

      // Victim signs in with Google (proving email ownership)
      const linked = await upsertGoogleOAuthUser({
        providerAccountId: `google-sub-${Date.now()}`,
        email: victimEmail,
        name: "Real Victim",
      });
      expect(linked.id).toBe(attackerRegistered.id);

      // Attacker's password MUST no longer log in
      expect(await authenticateCredentials(victimEmail, attackerPassword)).toBeNull();
      const row = await prisma.user.findUniqueOrThrow({ where: { id: linked.id } });
      expect(row.password_hash).toBeNull();
    });
  });

  describe("0.6 Rate limiter hardening, cleanup, and daily AI cap", () => {
    it("enforces limits when RATE_LIMIT_FORCE=true, ignores spoofed x-forwarded-for, frees expired buckets, and enforces daily AI cap", async () => {
      const rateLimitMod = (await import("@/server/guardrails/rate-limit")) as {
        enforceRateLimit: (key: string, limitPerMinute?: number, nowMs?: number) => void;
        enforceDailyAiQuota?: (userId: string, nowMs?: number) => void;
        getTrustedClientIp?: (headers: Headers) => string;
        cleanupRateLimitBuckets?: (nowMs?: number) => number;
        getRateLimitBucketCount?: () => number;
        resetRateLimitBucketsForTest?: () => void;
      };

      expect(typeof rateLimitMod.enforceDailyAiQuota).toBe("function");
      expect(typeof rateLimitMod.getTrustedClientIp).toBe("function");
      expect(typeof rateLimitMod.cleanupRateLimitBuckets).toBe("function");

      process.env.RATE_LIMIT_FORCE = "true";
      rateLimitMod.resetRateLimitBucketsForTest?.();

      // 1. Spoofing x-forwarded-for when TRUSTED_IP_HEADER is unset must NOT produce distinct IPs
      delete process.env.TRUSTED_IP_HEADER;
      const h1 = new Headers({ "x-forwarded-for": "1.1.1.1" });
      const h2 = new Headers({ "x-forwarded-for": "2.2.2.2" });
      expect(rateLimitMod.getTrustedClientIp!(h1)).toBe(rateLimitMod.getTrustedClientIp!(h2));

      // Authenticated route keys must never include x-forwarded-for
      const apiDir = path.resolve(process.cwd(), "src/app/api");
      const apiFiles = collectSourceFiles(apiDir);
      const xffOffenders = apiFiles
        .filter((f) => fs.readFileSync(f, "utf8").includes("x-forwarded-for"))
        .map((f) => path.relative(process.cwd(), f));
      expect(xffOffenders).toEqual([]);

      // 2. Per-minute limiter blocks after limit even under NODE_ENV=test when RATE_LIMIT_FORCE=true
      const now = 1_700_000_000_000;
      rateLimitMod.enforceRateLimit("nb_step:user-spoof-test", 2, now);
      rateLimitMod.enforceRateLimit("nb_step:user-spoof-test", 2, now + 100);
      expect(() =>
        rateLimitMod.enforceRateLimit("nb_step:user-spoof-test", 2, now + 200),
      ).toThrow(/breath|RATE_LIMITED/i);

      // 3. Cleanup frees expired buckets from memory
      expect(rateLimitMod.getRateLimitBucketCount!()).toBeGreaterThan(0);
      rateLimitMod.cleanupRateLimitBuckets!(now + 120_000);
      expect(rateLimitMod.getRateLimitBucketCount!()).toBe(0);

      // 4. Daily AI quota returns 429 when exceeded
      process.env.AI_DAILY_LIMIT_PER_USER = "3";
      rateLimitMod.enforceDailyAiQuota!("user-quota-1", now);
      rateLimitMod.enforceDailyAiQuota!("user-quota-1", now + 1000);
      rateLimitMod.enforceDailyAiQuota!("user-quota-1", now + 2000);
      try {
        rateLimitMod.enforceDailyAiQuota!("user-quota-1", now + 3000);
        expect.fail("Expected 429 AppError on daily AI quota overflow");
      } catch (err) {
        expect(err).toMatchObject({ status: 429 });
      }
    });
  });

  describe("0.7 Concurrent user code generation", () => {
    it("handles two parallel student registrations without P2002 unique-code collisions", async () => {
      const ts = Date.now();
      const [u1, u2] = await Promise.all([
        registerUser({
          name: "Concurrent Student A",
          email: `race-a-${ts}@example.com`,
          password: "Password@123",
          role: "student",
          class_name: "Class 7",
          preferred_language: "en",
        }),
        registerUser({
          name: "Concurrent Student B",
          email: `race-b-${ts}@example.com`,
          password: "Password@123",
          role: "student",
          class_name: "Class 7",
          preferred_language: "hi",
        }),
      ]);

      expect(u1.code).toMatch(/^S\d+$/);
      expect(u2.code).toMatch(/^S\d+$/);
      expect(u1.code).not.toBe(u2.code);
    });
  });
});
