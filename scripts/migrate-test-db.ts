import { execSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

function loadDotEnvIfPresent(): void {
  const envPath = path.resolve(process.cwd(), ".env");
  if (!fs.existsSync(envPath)) return;
  for (const rawLine of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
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

const testUrl = process.env.TEST_DATABASE_URL?.trim();
const mainUrl = process.env.DATABASE_URL?.trim();

if (!testUrl) {
  console.error("ERROR: TEST_DATABASE_URL must be set to migrate the test database.");
  process.exit(1);
}
if (mainUrl && testUrl === mainUrl) {
  console.error("ERROR: Refusing to migrate test DB because TEST_DATABASE_URL equals DATABASE_URL.");
  process.exit(1);
}

execSync("npx prisma migrate deploy", {
  stdio: "inherit",
  env: { ...process.env, DATABASE_URL: testUrl },
});
