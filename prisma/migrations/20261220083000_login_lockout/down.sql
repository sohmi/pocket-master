-- Rollback: remove login brute-force lockout columns from users
ALTER TABLE "users" DROP COLUMN "locked_until";
ALTER TABLE "users" DROP COLUMN "failed_login_count";
