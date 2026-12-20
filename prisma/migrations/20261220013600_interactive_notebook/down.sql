-- Down Migration: 20261220013600_interactive_notebook
DROP INDEX IF EXISTS "idx_notebook_steps_order";
DROP INDEX IF EXISTS "notebook_steps_order_key";
DROP TABLE IF EXISTS "notebook_steps";

DROP INDEX IF EXISTS "idx_notebook_topic";
DROP INDEX IF EXISTS "idx_notebook_student_status";
DROP TABLE IF EXISTS "notebook_problems";

ALTER TABLE "sessions" DROP COLUMN "recheck_completed_at";
