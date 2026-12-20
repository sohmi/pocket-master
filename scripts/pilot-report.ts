import fs from "node:fs";
import path from "node:path";
import { PrismaClient } from "@prisma/client";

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

const prisma = new PrismaClient();

async function main() {
  const [totalSteps, aiJudgedSteps, slips, disputedSlips] = await Promise.all([
    prisma.notebookStep.count(),
    prisma.notebookStep.count({ where: { ai_judged: true } }),
    prisma.notebookStep.count({ where: { verdict: "slip" } }),
    prisma.notebookStep.count({ where: { verdict: "slip", disputed: true } }),
  ]);

  const disputeRate = slips > 0 ? ((disputedSlips / slips) * 100).toFixed(1) : "0.0";

  console.log("=== Pocket Master Pilot Step-Verification Report ===");
  console.log(`Total steps:     ${totalSteps}`);
  console.log(`AI-judged steps: ${aiJudgedSteps}`);
  console.log(`Slips:           ${slips}`);
  console.log(`Disputed slips:  ${disputedSlips}`);
  console.log(`Dispute rate:    ${disputeRate}%`);
}

main()
  .catch((err) => {
    console.error("Failed to generate pilot report:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
