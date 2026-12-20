-- AlterTable: users (add email, scrypt password_hash, and OAuth avatar_url)
ALTER TABLE "users" ADD COLUMN "email" TEXT;
ALTER TABLE "users" ADD COLUMN "password_hash" TEXT;
ALTER TABLE "users" ADD COLUMN "avatar_url" TEXT;

-- CreateIndex: users_email_key
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateTable: oauth_accounts
CREATE TABLE "oauth_accounts" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "user_id" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "provider_account_id" TEXT NOT NULL,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "oauth_accounts_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "oauth_accounts_provider_account_key" ON "oauth_accounts"("provider", "provider_account_id");
CREATE INDEX "idx_oauth_accounts_user" ON "oauth_accounts"("user_id");

-- CreateTable: practice_sets (Easy -> Medium -> Hard Similar Problem Ladder)
CREATE TABLE "practice_sets" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "student_id" TEXT NOT NULL,
    "source_session_id" TEXT,
    "source_question" TEXT NOT NULL,
    "grade_level" TEXT NOT NULL,
    "topic" TEXT NOT NULL,
    "misconception_slug" TEXT NOT NULL,
    "misconception_label" TEXT NOT NULL,
    "language" TEXT NOT NULL DEFAULT 'en' CHECK ("language" IN ('en', 'hi', 'mr')),
    "variation_seed" INTEGER NOT NULL DEFAULT 1,
    "ai_mode" TEXT NOT NULL DEFAULT 'parametric_fallback',
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "practice_sets_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "users" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "practice_sets_source_session_id_fkey" FOREIGN KEY ("source_session_id") REFERENCES "sessions" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE INDEX "idx_practice_sets_student" ON "practice_sets"("student_id", "created_at");
CREATE INDEX "idx_practice_sets_session" ON "practice_sets"("source_session_id");

-- CreateTable: practice_questions
CREATE TABLE "practice_questions" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "set_id" TEXT NOT NULL,
    "level_order" INTEGER NOT NULL CHECK ("level_order" IN (1, 2, 3)),
    "difficulty" TEXT NOT NULL CHECK ("difficulty" IN ('easy', 'medium', 'hard')),
    "title" TEXT NOT NULL,
    "problem_prompt" TEXT NOT NULL,
    "why_similar" TEXT NOT NULL,
    "hint" TEXT NOT NULL,
    "step_by_step_solution" TEXT NOT NULL,
    "canonical_answer" TEXT NOT NULL,
    "answer_type" TEXT NOT NULL DEFAULT 'rational',
    "status" TEXT NOT NULL DEFAULT 'pending' CHECK ("status" IN ('pending', 'solved', 'revealed')),
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "last_student_answer" TEXT,
    "solved_at" DATETIME,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "practice_questions_set_id_fkey" FOREIGN KEY ("set_id") REFERENCES "practice_sets" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "practice_questions_set_order_key" ON "practice_questions"("set_id", "level_order");
CREATE INDEX "idx_practice_questions_set_status" ON "practice_questions"("set_id", "status");
