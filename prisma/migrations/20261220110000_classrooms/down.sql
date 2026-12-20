-- Rollback: remove classroom scoping relation and classrooms table
ALTER TABLE "users" DROP CONSTRAINT IF EXISTS "users_classroom_id_fkey";
DROP INDEX IF EXISTS "idx_users_classroom";
ALTER TABLE "users" DROP COLUMN IF EXISTS "classroom_id";
DROP TABLE IF EXISTS "classrooms";
