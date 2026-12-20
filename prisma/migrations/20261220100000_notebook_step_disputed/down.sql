-- Rollback: remove ai_judged and disputed columns from notebook_steps
ALTER TABLE "notebook_steps" DROP COLUMN "disputed";
ALTER TABLE "notebook_steps" DROP COLUMN "ai_judged";
