import fs from "node:fs";
import path from "node:path";

/**
 * Minimal .env loader for Vitest so TEST_DATABASE_URL can be read from local .env
 * without adding a dotenv dependency or overriding already-exported shell env vars.
 */
function loadDotEnvIfPresent(): void {
  const envPath = path.resolve(process.cwd(), ".env");
  if (!fs.existsSync(envPath)) return;
  const lines = fs.readFileSync(envPath, "utf8").split(/\r?\n/);
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eqIdx = line.indexOf("=");
    if (eqIdx <= 0) continue;
    const key = line.slice(0, eqIdx).trim();
    let val = line.slice(eqIdx + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    if (process.env[key] === undefined) {
      process.env[key] = val;
    }
  }
}

loadDotEnvIfPresent();

const testDbUrl = process.env.TEST_DATABASE_URL?.trim();
const mainDbUrl = process.env.DATABASE_URL?.trim();

if (!testDbUrl) {
  throw new Error(
    "TEST_DATABASE_URL must be set to a dedicated PostgreSQL test database before running Vitest (so tests never touch DATABASE_URL).",
  );
}

if (mainDbUrl && testDbUrl === mainDbUrl) {
  throw new Error(
    "Refusing to run tests: TEST_DATABASE_URL must point to a separate database from DATABASE_URL.",
  );
}

// Point Prisma at the isolated test database for the entire Vitest run
process.env.DATABASE_URL = testDbUrl;
