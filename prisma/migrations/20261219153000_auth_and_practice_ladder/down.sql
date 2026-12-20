-- Down Migration: 20261219153000_auth_and_practice_ladder
DROP INDEX IF EXISTS "idx_practice_questions_set_status";
DROP INDEX IF EXISTS "practice_questions_set_order_key";
DROP TABLE IF EXISTS "practice_questions";

DROP INDEX IF EXISTS "idx_practice_sets_session";
DROP INDEX IF EXISTS "idx_practice_sets_student";
DROP TABLE IF EXISTS "practice_sets";

DROP INDEX IF EXISTS "idx_oauth_accounts_user";
DROP INDEX IF EXISTS "oauth_accounts_provider_account_key";
DROP TABLE IF EXISTS "oauth_accounts";

DROP INDEX IF EXISTS "users_email_key";
-- SQLite note: ALTER TABLE DROP COLUMN supported in SQLite 3.35+
ALTER TABLE "users" DROP COLUMN "avatar_url";
ALTER TABLE "users" DROP COLUMN "password_hash";
ALTER TABLE "users" DROP COLUMN "email";
