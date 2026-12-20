import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

describe("Phase 6 — Cloud Run Deployment Readiness", () => {
  it("enables Next.js standalone output and PORT-aware start script", () => {
    const nextConfig = fs.readFileSync(path.resolve(process.cwd(), "next.config.ts"), "utf8");
    expect(nextConfig).toContain('output: "standalone"');

    const pkg = JSON.parse(
      fs.readFileSync(path.resolve(process.cwd(), "package.json"), "utf8"),
    ) as { scripts: Record<string, string> };
    expect(pkg.scripts.start).not.toContain("--port 3000");
  });

  it("provides a multi-stage PORT-aware Dockerfile that never runs migrations on container start", () => {
    const dockerfilePath = path.resolve(process.cwd(), "Dockerfile");
    expect(fs.existsSync(dockerfilePath)).toBe(true);
    const dockerfile = fs.readFileSync(dockerfilePath, "utf8");

    const fromStages = dockerfile.match(/^FROM\s+/gm) ?? [];
    expect(fromStages.length).toBeGreaterThanOrEqual(3);
    expect(dockerfile).toContain("standalone");
    expect(dockerfile).toContain("PORT");
    expect(dockerfile).toContain("server.js");
    // CMD / ENTRYPOINT must never invoke prisma migrate deploy on container startup
    const cmdLines = dockerfile.match(/^(?:CMD|ENTRYPOINT)\s+.+$/gm) ?? [];
    expect(cmdLines.length).toBeGreaterThan(0);
    for (const line of cmdLines) {
      expect(line).not.toMatch(/prisma\s+migrate/i);
    }
  });

  it("provides .dockerignore excluding node_modules, .next, .env*, and .git", () => {
    const ignorePath = path.resolve(process.cwd(), ".dockerignore");
    expect(fs.existsSync(ignorePath)).toBe(true);
    const ignore = fs.readFileSync(ignorePath, "utf8");

    expect(ignore).toMatch(/^node_modules$/m);
    expect(ignore).toMatch(/^\.next$/m);
    expect(ignore).toMatch(/^\.env\*$/m);
    expect(ignore).toMatch(/^\.git$/m);
  });

  it("provides docs/DEPLOY.md with Cloud Run, Cloud SQL unix-socket, Secret Manager, migration job, and cost-safety docs", () => {
    const deployPath = path.resolve(process.cwd(), "docs/DEPLOY.md");
    expect(fs.existsSync(deployPath)).toBe(true);
    const doc = fs.readFileSync(deployPath, "utf8");

    expect(doc).toContain("Secret Manager");
    expect(doc).toContain("AUTH_SECRET");
    expect(doc).toContain("GEMINI_API_KEY");
    expect(doc).toContain("DATABASE_URL");
    expect(doc).toContain("TEACHER_INVITE_CODE");
    expect(doc).toContain("/cloudsql/");
    expect(doc).toContain("prisma migrate deploy");
    expect(doc).toContain("--min-instances=0");
    expect(doc).toContain("--max-instances=");
    expect(doc).toContain("db-f1-micro");
    expect(doc).toContain("gcloud services enable");
  });
});
