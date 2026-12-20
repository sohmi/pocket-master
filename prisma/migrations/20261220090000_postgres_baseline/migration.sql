-- PostgreSQL Baseline Migration for Pocket Master (Class 6-10 Maths PWA)
-- Preserves all domain CHECK constraints including sessions.image_url IS NULL (in-memory photo privacy)

-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateTable: users
CREATE TABLE "users" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT,
    "password_hash" TEXT,
    "failed_login_count" INTEGER NOT NULL DEFAULT 0,
    "locked_until" TIMESTAMP(3),
    "avatar_url" TEXT,
    "role" TEXT NOT NULL CHECK ("role" IN ('student', 'teacher')),
    "class_name" TEXT NOT NULL,
    "preferred_language" TEXT NOT NULL DEFAULT 'en' CHECK ("preferred_language" IN ('en', 'hi', 'mr')),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable: oauth_accounts
CREATE TABLE "oauth_accounts" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "provider_account_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "oauth_accounts_pkey" PRIMARY KEY ("id")
);

-- CreateTable: sessions
CREATE TABLE "sessions" (
    "id" TEXT NOT NULL,
    "student_id" TEXT NOT NULL,
    "grade_level" TEXT NOT NULL,
    "topic" TEXT NOT NULL,
    "image_url" TEXT CHECK ("image_url" IS NULL),
    "extracted_problem" TEXT NOT NULL,
    "student_steps_json" TEXT NOT NULL DEFAULT '[]',
    "first_wrong_step" TEXT NOT NULL,
    "misconception_slug" TEXT NOT NULL,
    "misconception_label" TEXT NOT NULL,
    "friendly_summary" TEXT NOT NULL DEFAULT '',
    "clarity_score" INTEGER NOT NULL DEFAULT 0 CHECK ("clarity_score" >= 0 AND "clarity_score" <= 3),
    "status" TEXT NOT NULL CHECK ("status" IN ('diagnosing', 'teaching', 'proving', 'completed')),
    "practice_problem" TEXT,
    "practice_canonical_answer" TEXT,
    "practice_answer_type" TEXT,
    "practice_hint" TEXT,
    "practice_attempts" INTEGER NOT NULL DEFAULT 0,
    "used_ai_fallback" BOOLEAN NOT NULL DEFAULT false,
    "recheck_due_at" TIMESTAMP(3),
    "recheck_completed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable: messages
CREATE TABLE "messages" (
    "id" TEXT NOT NULL,
    "session_id" TEXT NOT NULL,
    "sender" TEXT NOT NULL CHECK ("sender" IN ('student', 'ai_classmate')),
    "content" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "messages_pkey" PRIMARY KEY ("id")
);

-- CreateTable: practice_sets
CREATE TABLE "practice_sets" (
    "id" TEXT NOT NULL,
    "student_id" TEXT NOT NULL,
    "source_session_id" TEXT,
    "source_question" TEXT NOT NULL,
    "grade_level" TEXT NOT NULL,
    "topic" TEXT NOT NULL,
    "misconception_slug" TEXT NOT NULL,
    "misconception_label" TEXT NOT NULL,
    "dna_json" TEXT NOT NULL DEFAULT '{}',
    "language" TEXT NOT NULL DEFAULT 'en' CHECK ("language" IN ('en', 'hi', 'mr')),
    "variation_seed" INTEGER NOT NULL DEFAULT 1,
    "ai_mode" TEXT NOT NULL DEFAULT 'gemini',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "practice_sets_pkey" PRIMARY KEY ("id")
);

-- CreateTable: practice_questions
CREATE TABLE "practice_questions" (
    "id" TEXT NOT NULL,
    "set_id" TEXT NOT NULL,
    "level_order" INTEGER NOT NULL CHECK ("level_order" IN (1, 2, 3, 4)),
    "difficulty" TEXT NOT NULL CHECK ("difficulty" IN ('easy', 'medium', 'hard', 'boss')),
    "title" TEXT NOT NULL,
    "problem_prompt" TEXT NOT NULL,
    "why_similar" TEXT NOT NULL,
    "hint" TEXT NOT NULL,
    "scaffold_steps_json" TEXT NOT NULL DEFAULT '[]',
    "trap_answers_json" TEXT NOT NULL DEFAULT '[]',
    "step_by_step_solution" TEXT NOT NULL,
    "canonical_answer" TEXT NOT NULL,
    "answer_type" TEXT NOT NULL DEFAULT 'rational',
    "status" TEXT NOT NULL DEFAULT 'pending' CHECK ("status" IN ('pending', 'solved', 'revealed')),
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "last_student_answer" TEXT,
    "solved_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "practice_questions_pkey" PRIMARY KEY ("id")
);

-- CreateTable: notebook_problems
CREATE TABLE "notebook_problems" (
    "id" TEXT NOT NULL,
    "student_id" TEXT NOT NULL,
    "linked_session_id" TEXT,
    "recheck_source_session_id" TEXT,
    "grade_level" TEXT NOT NULL,
    "topic" TEXT NOT NULL,
    "difficulty" TEXT NOT NULL DEFAULT 'medium' CHECK ("difficulty" IN ('easy', 'medium', 'hard', 'boss')),
    "source_type" TEXT NOT NULL DEFAULT 'custom' CHECK ("source_type" IN ('custom', 'chapter', 'recheck', 'adaptive')),
    "language" TEXT NOT NULL DEFAULT 'en' CHECK ("language" IN ('en', 'hi', 'mr')),
    "problem_prompt" TEXT NOT NULL,
    "canonical_answer" TEXT NOT NULL,
    "answer_type" TEXT NOT NULL DEFAULT 'rational',
    "hint" TEXT NOT NULL DEFAULT '',
    "target_misconception_slug" TEXT,
    "status" TEXT NOT NULL DEFAULT 'in_progress' CHECK ("status" IN ('in_progress', 'solved')),
    "slip_count" INTEGER NOT NULL DEFAULT 0,
    "solved_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "notebook_problems_pkey" PRIMARY KEY ("id")
);

-- CreateTable: notebook_steps
CREATE TABLE "notebook_steps" (
    "id" TEXT NOT NULL,
    "notebook_id" TEXT NOT NULL,
    "step_number" INTEGER NOT NULL CHECK ("step_number" >= 1 AND "step_number" <= 30),
    "raw_input" TEXT NOT NULL,
    "verdict" TEXT NOT NULL CHECK ("verdict" IN ('valid_step', 'solved', 'slip')),
    "feedback" TEXT NOT NULL,
    "misconception_slug" TEXT,
    "misconception_label" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "notebook_steps_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_code_key" ON "users"("code");
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");
CREATE INDEX "idx_users_role_class" ON "users"("role", "class_name");
CREATE INDEX "idx_oauth_accounts_user" ON "oauth_accounts"("user_id");
CREATE UNIQUE INDEX "oauth_accounts_provider_account_key" ON "oauth_accounts"("provider", "provider_account_id");
CREATE INDEX "idx_sessions_filter" ON "sessions"("grade_level", "topic", "created_at");
CREATE INDEX "idx_sessions_misconception" ON "sessions"("misconception_label", "status");
CREATE INDEX "idx_sessions_student_recheck" ON "sessions"("student_id", "status", "recheck_due_at");
CREATE INDEX "idx_messages_session_time" ON "messages"("session_id", "created_at");
CREATE INDEX "idx_practice_sets_student" ON "practice_sets"("student_id", "created_at");
CREATE INDEX "idx_practice_sets_session" ON "practice_sets"("source_session_id");
CREATE INDEX "idx_practice_questions_set_status" ON "practice_questions"("set_id", "status");
CREATE UNIQUE INDEX "practice_questions_set_order_key" ON "practice_questions"("set_id", "level_order");
CREATE INDEX "idx_notebook_student_status" ON "notebook_problems"("student_id", "status", "updated_at");
CREATE INDEX "idx_notebook_topic" ON "notebook_problems"("student_id", "topic", "status");
CREATE INDEX "idx_notebook_steps_order" ON "notebook_steps"("notebook_id", "step_number");
CREATE UNIQUE INDEX "notebook_steps_order_key" ON "notebook_steps"("notebook_id", "step_number");

-- AddForeignKey
ALTER TABLE "oauth_accounts" ADD CONSTRAINT "oauth_accounts_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "messages" ADD CONSTRAINT "messages_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "practice_sets" ADD CONSTRAINT "practice_sets_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "practice_sets" ADD CONSTRAINT "practice_sets_source_session_id_fkey" FOREIGN KEY ("source_session_id") REFERENCES "sessions"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "practice_questions" ADD CONSTRAINT "practice_questions_set_id_fkey" FOREIGN KEY ("set_id") REFERENCES "practice_sets"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "notebook_problems" ADD CONSTRAINT "notebook_problems_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "notebook_problems" ADD CONSTRAINT "notebook_problems_linked_session_id_fkey" FOREIGN KEY ("linked_session_id") REFERENCES "sessions"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "notebook_steps" ADD CONSTRAINT "notebook_steps_notebook_id_fkey" FOREIGN KEY ("notebook_id") REFERENCES "notebook_problems"("id") ON DELETE CASCADE ON UPDATE CASCADE;
