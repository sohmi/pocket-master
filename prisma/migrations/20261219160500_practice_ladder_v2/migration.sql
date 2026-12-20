-- Additive Practice Ladder v2 Migration: Question DNA, Guided Scaffolds, Trap Diagnosis, and Level 4 Boss HOTS
ALTER TABLE "practice_sets" ADD COLUMN "dna_json" TEXT NOT NULL DEFAULT '{}';

PRAGMA foreign_keys=OFF;

CREATE TABLE "new_practice_questions" (
    "id" TEXT NOT NULL PRIMARY KEY,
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
    "solved_at" DATETIME,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "practice_questions_set_id_fkey" FOREIGN KEY ("set_id") REFERENCES "practice_sets" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

INSERT INTO "new_practice_questions" (
    "id", "set_id", "level_order", "difficulty", "title", "problem_prompt",
    "why_similar", "hint", "step_by_step_solution", "canonical_answer",
    "answer_type", "status", "attempts", "last_student_answer", "solved_at", "created_at"
)
SELECT
    "id", "set_id", "level_order", "difficulty", "title", "problem_prompt",
    "why_similar", "hint", "step_by_step_solution", "canonical_answer",
    "answer_type", "status", "attempts", "last_student_answer", "solved_at", "created_at"
FROM "practice_questions";

DROP TABLE "practice_questions";
ALTER TABLE "new_practice_questions" RENAME TO "practice_questions";

CREATE UNIQUE INDEX "practice_questions_set_order_key" ON "practice_questions"("set_id", "level_order");
CREATE INDEX "idx_practice_questions_set_status" ON "practice_questions"("set_id", "status");

PRAGMA foreign_keys=ON;
