-- Additive Migration: Interactive Step-by-Step Notebook & Playable 3-Day Rechecks
ALTER TABLE "sessions" ADD COLUMN "recheck_completed_at" DATETIME;

CREATE TABLE "notebook_problems" (
    "id" TEXT NOT NULL PRIMARY KEY,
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
    "solved_at" DATETIME,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "notebook_problems_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "users" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "notebook_problems_linked_session_id_fkey" FOREIGN KEY ("linked_session_id") REFERENCES "sessions" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE INDEX "idx_notebook_student_status" ON "notebook_problems"("student_id", "status", "updated_at");
CREATE INDEX "idx_notebook_topic" ON "notebook_problems"("student_id", "topic", "status");

CREATE TABLE "notebook_steps" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "notebook_id" TEXT NOT NULL,
    "step_number" INTEGER NOT NULL CHECK ("step_number" >= 1 AND "step_number" <= 30),
    "raw_input" TEXT NOT NULL,
    "verdict" TEXT NOT NULL CHECK ("verdict" IN ('valid_step', 'solved', 'slip')),
    "feedback" TEXT NOT NULL,
    "misconception_slug" TEXT,
    "misconception_label" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "notebook_steps_notebook_id_fkey" FOREIGN KEY ("notebook_id") REFERENCES "notebook_problems" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "notebook_steps_order_key" ON "notebook_steps"("notebook_id", "step_number");
CREATE INDEX "idx_notebook_steps_order" ON "notebook_steps"("notebook_id", "step_number");
