-- CreateTable: users
CREATE TABLE "users" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "role" TEXT NOT NULL CHECK ("role" IN ('student', 'teacher')),
    "class_name" TEXT NOT NULL,
    "preferred_language" TEXT NOT NULL DEFAULT 'en' CHECK ("preferred_language" IN ('en', 'hi', 'mr')),
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable: sessions
CREATE TABLE "sessions" (
    "id" TEXT NOT NULL PRIMARY KEY,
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
    "recheck_due_at" DATETIME,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "sessions_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "users" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable: messages
CREATE TABLE "messages" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "session_id" TEXT NOT NULL,
    "sender" TEXT NOT NULL CHECK ("sender" IN ('student', 'ai_classmate')),
    "content" TEXT NOT NULL,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "messages_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "sessions" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX "users_code_key" ON "users"("code");
CREATE INDEX "idx_users_role_class" ON "users"("role", "class_name");
CREATE INDEX "idx_sessions_filter" ON "sessions"("grade_level", "topic", "created_at");
CREATE INDEX "idx_sessions_misconception" ON "sessions"("misconception_label", "status");
CREATE INDEX "idx_sessions_student_recheck" ON "sessions"("student_id", "status", "recheck_due_at");
CREATE INDEX "idx_messages_session_time" ON "messages"("session_id", "created_at");
