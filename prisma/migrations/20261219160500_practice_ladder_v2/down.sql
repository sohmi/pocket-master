-- Down Migration: 20261219160500_practice_ladder_v2
PRAGMA foreign_keys=OFF;

CREATE TABLE "old_practice_questions" (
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

INSERT INTO "old_practice_questions" (
    "id", "set_id", "level_order", "difficulty", "title", "problem_prompt",
    "why_similar", "hint", "step_by_step_solution", "canonical_answer",
    "answer_type", "status", "attempts", "last_student_answer", "solved_at", "created_at"
)
SELECT
    "id", "set_id", "level_order", "difficulty", "title", "problem_prompt",
    "why_similar", "hint", "step_by_step_solution", "canonical_answer",
    "answer_type", "status", "attempts", "last_student_answer", "solved_at", "created_at"
FROM "practice_questions"
WHERE "level_order" <= 3;

DROP TABLE "practice_questions";
ALTER TABLE "old_practice_questions" RENAME TO "practice_questions";

CREATE UNIQUE INDEX "practice_questions_set_order_key" ON "practice_questions"("set_id", "level_order");
CREATE INDEX "idx_practice_questions_set_status" ON "practice_questions"("set_id", "status");

ALTER TABLE "practice_sets" DROP COLUMN "dna_json";
PRAGMA foreign_keys=ON;
