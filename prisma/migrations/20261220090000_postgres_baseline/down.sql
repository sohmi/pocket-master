-- Rollback PostgreSQL Baseline Migration (drops all application tables in reverse dependency order)
DROP TABLE IF EXISTS "notebook_steps";
DROP TABLE IF EXISTS "notebook_problems";
DROP TABLE IF EXISTS "practice_questions";
DROP TABLE IF EXISTS "practice_sets";
DROP TABLE IF EXISTS "messages";
DROP TABLE IF EXISTS "sessions";
DROP TABLE IF EXISTS "oauth_accounts";
DROP TABLE IF EXISTS "users";
