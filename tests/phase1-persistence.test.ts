import { describe, expect, it, vi } from "vitest";
import { GET as healthGet } from "@/app/api/health/route";
import { prisma } from "@/server/db/client";
import { runSeed } from "../prisma/seed";

describe("Phase 1 — PostgreSQL Persistence & Health Check", () => {
  it("runs a trivial DB query in GET /api/health and returns 200 ok when connected", async () => {
    const res = await healthGet();
    expect(res.status).toBe(200);
    const body = (await res.json()) as { status: string; database: string };
    expect(body.status).toBe("ok");
    expect(body.database).toBe("ok");
  });

  it("returns 503 failed from GET /api/health when the database query fails", async () => {
    const spy = vi.spyOn(prisma, "$queryRaw").mockRejectedValueOnce(new Error("connection refused"));
    try {
      const res = await healthGet();
      expect(res.status).toBe(503);
      const body = (await res.json()) as { status: string; database: string };
      expect(body.status).toBe("failed");
      expect(body.database).toBe("failed");
    } finally {
      spy.mockRestore();
    }
  });

  it("preserves the PostgreSQL CHECK constraint enforcing sessions.image_url IS NULL", async () => {
    process.env.SEED_RESET = "true";
    await runSeed(prisma);
    const s1 = await prisma.user.findUniqueOrThrow({ where: { code: "S1" } });

    await expect(
      prisma.session.create({
        data: {
          student_id: s1.id,
          grade_level: "Class 6",
          topic: "LCM & HCF",
          image_url: "https://example.com/should-be-blocked.jpg",
          extracted_problem: "LCM of 12 and 18",
          first_wrong_step: "6",
          misconception_slug: "confuses_lcm_hcf",
          misconception_label: "Confuses LCM/HCF",
          status: "teaching",
        },
      }),
    ).rejects.toThrow(/image_url|check/i);
  });

  it("runs tests strictly against TEST_DATABASE_URL rather than production/dev DATABASE_URL", () => {
    expect(process.env.TEST_DATABASE_URL).toBeTruthy();
    expect(process.env.DATABASE_URL).toBe(process.env.TEST_DATABASE_URL);
  });
});
