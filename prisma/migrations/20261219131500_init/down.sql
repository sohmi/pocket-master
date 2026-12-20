-- Down Migration: 20261219131500_init
DROP INDEX IF EXISTS "idx_messages_session_time";
DROP INDEX IF EXISTS "idx_sessions_student_recheck";
DROP INDEX IF EXISTS "idx_sessions_misconception";
DROP INDEX IF EXISTS "idx_sessions_filter";
DROP INDEX IF EXISTS "users_code_key";
DROP INDEX IF EXISTS "idx_users_role_class";

DROP TABLE IF EXISTS "messages";
DROP TABLE IF EXISTS "sessions";
DROP TABLE IF EXISTS "users";
