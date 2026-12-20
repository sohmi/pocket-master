-- AlterTable: track AI-judged steps and student-disputed slips on notebook_steps
ALTER TABLE "notebook_steps" ADD COLUMN "ai_judged" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "notebook_steps" ADD COLUMN "disputed" BOOLEAN NOT NULL DEFAULT false;
