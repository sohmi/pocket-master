"use client";

import React, { useRef, useState } from "react";
import {
  AlertCircle,
  ArrowDownCircle,
  ArrowRight,
  Award,
  BookOpen,
  Camera,
  CheckCircle2,
  Crown,
  Dna,
  Eye,
  Flame,
  HelpCircle,
  Layers,
  ListChecks,
  Loader2,
  MessageSquareHeart,
  RefreshCw,
  Sparkles,
  Star,
  Target,
  X,
} from "lucide-react";
import { MathProse } from "@/components/MathText";
import { MathInputBar } from "@/components/student/MathInputBar";
import { compressImageInMemory } from "@/lib/compress-image";
import type { SupportedLanguage } from "@/lib/samples";
import type {
  AdaptiveRecommendation,
  ClientPracticeQuestionDto,
  ClientPracticeSetDto,
  TrapCaughtInfo,
} from "@/server/services/practice-ladder-service";

const LADDER_PRESETS = [
  { label: "Class 6 • HCF(24, 36)", question: "Find the HCF of 24 and 36" },
  { label: "Class 6 • LCM(12, 18)", question: "Find the LCM of 12 and 18" },
  { label: "Class 7 • 3/4 − 1/6", question: "Compute 3/4 - 1/6" },
  { label: "Class 7 • 2/3 ÷ 1/4", question: "Divide 2/3 ÷ 1/4" },
  { label: "Class 8 • 5m − 12 = 18", question: "Solve 5m - 12 = 18" },
  { label: "Class 9 • (y − 4)²", question: "Expand (y - 4)^2" },
  { label: "Class 10 • x² − 5x + 6 = 0", question: "Solve x^2 - 5x + 6 = 0" },
  { label: "Class 10 • sin(30°) + sin(60°)", question: "Evaluate sin(30°) + sin(60°)" },
  { label: "Class 10 • AP 10th Term", question: "Find the 10th term of the AP 3, 7, 11, ..." },
];

function difficultyStyle(diff: "easy" | "medium" | "hard" | "boss"): {
  pill: string;
  border: string;
  label: string;
  tabColor: string;
} {
  if (diff === "easy") {
    return {
      pill: "bg-emerald-500/20 text-emerald-300 border-emerald-400/40",
      border: "border-emerald-500/50",
      label: "Level 1 • EASY (Guided Warmup)",
      tabColor: "text-emerald-300",
    };
  }
  if (diff === "medium") {
    return {
      pill: "bg-amber-500/20 text-amber-300 border-amber-400/40",
      border: "border-amber-500/50",
      label: "Level 2 • MEDIUM (Direct Twin)",
      tabColor: "text-amber-300",
    };
  }
  if (diff === "hard") {
    return {
      pill: "bg-rose-500/20 text-rose-300 border-rose-400/40",
      border: "border-rose-500/50",
      label: "Level 3 • HARD (Exam Twist)",
      tabColor: "text-rose-300",
    };
  }
  return {
    pill: "bg-purple-500/20 text-purple-200 border-purple-400/50",
    border: "border-purple-400/60",
    label: "Level 4 • BOSS HOTS (CBSE Mastery)",
    tabColor: "text-purple-300",
  };
}

export interface PracticeLadderPanelProps {
  language: SupportedLanguage;
  activeSet: ClientPracticeSetDto | null;
  recentSets: ClientPracticeSetDto[];
  onSetActive: (set: ClientPracticeSetDto) => void;
  onSetsUpdated: (updated: ClientPracticeSetDto) => void;
  onBridgeToClassmate?: (problem: string, wrongAnswer: string) => void;
}

export function PracticeLadderPanel({
  language,
  activeSet,
  recentSets,
  onSetActive,
  onSetsUpdated,
  onBridgeToClassmate,
}: PracticeLadderPanelProps) {
  const [questionInput, setQuestionInput] = useState<string>(
    activeSet?.source_question ?? "",
  );
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [selectedOrder, setSelectedOrder] = useState<1 | 2 | 3 | 4>(1);
  const [guidedMode, setGuidedMode] = useState<boolean>(true);
  const [scaffoldDrafts, setScaffoldDrafts] = useState<Record<string, string>>({});
  const [scaffoldDone, setScaffoldDone] = useState<Record<string, boolean>>({});
  const [scaffoldHints, setScaffoldHints] = useState<Record<string, string>>({});
  const [checkingStepKey, setCheckingStepKey] = useState<string | null>(null);

  const [answerDrafts, setAnswerDrafts] = useState<Record<string, string>>({});
  const [openHints, setOpenHints] = useState<Record<string, boolean>>({});
  const [feedbackMap, setFeedbackMap] = useState<
    Record<
      string,
      {
        correct: boolean;
        message: string;
        trapCaught: TrapCaughtInfo | null;
        adaptiveRecommendation: AdaptiveRecommendation;
        submittedAnswer: string;
      }
    >
  >({});

  const [isGenerating, setIsGenerating] = useState(false);
  const [submittingId, setSubmittingId] = useState<string | null>(null);
  const [revealingId, setRevealingId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const photoInputRef = useRef<HTMLInputElement | null>(null);

  const generateLadder = async (
    overrideQuestion?: string,
    variationSeed?: number,
    meta?: {
      sourceSessionId?: string;
      gradeLevel?: string;
      topic?: string;
      misconceptionSlug?: string;
      misconceptionLabel?: string;
    },
  ) => {
    const qText = (overrideQuestion ?? questionInput).trim();
    if (!photoFile && qText.length < 2) {
      setErrorMsg("Type any Class 6–10 math question, snap a textbook photo, or pick a preset.");
      return;
    }

    setIsGenerating(true);
    setErrorMsg(null);
    try {
      let res: Response;
      if (photoFile && !overrideQuestion) {
        const compressed = await compressImageInMemory(photoFile);
        const form = new FormData();
        form.set("language", language);
        if (qText) form.set("sourceQuestion", qText);
        if (variationSeed) form.set("variationSeed", String(variationSeed));
        form.set("image", compressed);
        res = await fetch("/api/practice-ladder", { method: "POST", body: form });
      } else {
        res = await fetch("/api/practice-ladder", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            sourceQuestion: qText,
            language,
            ...(variationSeed ? { variationSeed } : {}),
            ...(meta ?? {}),
          }),
        });
      }

      const payload = (await res.json()) as {
        practiceSet?: ClientPracticeSetDto;
        error?: { message?: string };
      };
      if (!res.ok || !payload.practiceSet) {
        throw new Error(payload.error?.message ?? "Could not generate similar problems.");
      }

      setQuestionInput(payload.practiceSet.source_question);
      setPhotoFile(null);
      if (photoInputRef.current) photoInputRef.current.value = "";
      onSetsUpdated(payload.practiceSet);
      onSetActive(payload.practiceSet);
      setSelectedOrder(1);
      setGuidedMode(true);
      setFeedbackMap({});
      setOpenHints({});
      setScaffoldDone({});
      setScaffoldHints({});
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to generate practice ladder.");
    } finally {
      setIsGenerating(false);
    }
  };

  const handleScaffoldCheck = async (
    q: ClientPracticeQuestionDto,
    stepIdx: number,
  ) => {
    const key = `${q.id}:${stepIdx}`;
    const ans = (scaffoldDrafts[key] ?? "").trim();
    if (!ans || checkingStepKey) return;

    setCheckingStepKey(key);
    try {
      const res = await fetch(
        `/api/practice-ladder/questions/${encodeURIComponent(q.id)}/scaffold`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ stepIndex: stepIdx, answer: ans, language }),
        },
      );
      const payload = (await res.json()) as { correct?: boolean; feedback?: string };
      if (payload.correct) {
        setScaffoldDone((prev) => ({ ...prev, [key]: true }));
        setScaffoldHints((prev) => ({ ...prev, [key]: payload.feedback ?? "Correct!" }));
        // If this was the final step of Easy, auto-populate the main answer box for effortless submit!
        if (stepIdx === q.scaffold_steps.length - 1) {
          setAnswerDrafts((prev) => ({ ...prev, [q.id]: ans }));
        }
      } else {
        setScaffoldHints((prev) => ({
          ...prev,
          [key]: payload.feedback ?? "Check the hint and try again!",
        }));
      }
    } catch {
      setScaffoldHints((prev) => ({ ...prev, [key]: "Could not check step right now." }));
    } finally {
      setCheckingStepKey(null);
    }
  };

  const handleAnswerSubmit = async (e: React.FormEvent, q: ClientPracticeQuestionDto) => {
    e.preventDefault();
    const ans = (answerDrafts[q.id] ?? "").trim();
    if (!ans || submittingId) return;

    setSubmittingId(q.id);
    setErrorMsg(null);

    try {
      const res = await fetch(
        `/api/practice-ladder/questions/${encodeURIComponent(q.id)}/answer`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ answer: ans, language }),
        },
      );
      const payload = (await res.json()) as {
        correct?: boolean;
        feedback?: string;
        trapCaught?: TrapCaughtInfo | null;
        adaptiveRecommendation?: AdaptiveRecommendation;
        practiceSet?: ClientPracticeSetDto;
        error?: { message?: string };
      };

      if (!res.ok || !payload.practiceSet) {
        throw new Error(payload.error?.message ?? "Could not verify answer.");
      }

      onSetsUpdated(payload.practiceSet);
      onSetActive(payload.practiceSet);
      setFeedbackMap((prev) => ({
        ...prev,
        [q.id]: {
          correct: Boolean(payload.correct),
          message: payload.feedback ?? "",
          trapCaught: payload.trapCaught ?? null,
          adaptiveRecommendation: payload.adaptiveRecommendation ?? null,
          submittedAnswer: ans,
        },
      }));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Verification failed.");
    } finally {
      setSubmittingId(null);
    }
  };

  const handleRevealSolution = async (q: ClientPracticeQuestionDto) => {
    setRevealingId(q.id);
    setErrorMsg(null);
    try {
      const res = await fetch(
        `/api/practice-ladder/questions/${encodeURIComponent(q.id)}/reveal`,
        { method: "POST" },
      );
      const payload = (await res.json()) as {
        practiceSet?: ClientPracticeSetDto;
        error?: { message?: string };
      };
      if (!res.ok || !payload.practiceSet) {
        throw new Error(payload.error?.message ?? "Could not reveal worked solution.");
      }
      onSetsUpdated(payload.practiceSet);
      onSetActive(payload.practiceSet);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Reveal failed.");
    } finally {
      setRevealingId(null);
    }
  };

  const activeQuestion =
    activeSet?.questions.find((q) => q.level_order === selectedOrder) ??
    activeSet?.questions[0] ??
    null;

  return (
    <div className="space-y-5">
      {/* Generator Input Card */}
      <section
        aria-labelledby="ladder-generator-heading"
        className="rounded-2xl bg-[#1E293B] border border-slate-700/80 p-4 sm:p-6 space-y-4 shadow-xl"
      >
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <div className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-[#FACC15] mb-1">
              <Layers className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Adaptive Easy → Medium → Hard → Boss HOTS Engine</span>
            </div>
            <h2
              id="ladder-generator-heading"
              className="text-base sm:text-lg font-extrabold text-white"
            >
              Generate Exact Similar Problems From Any Question
            </h2>
            <p className="text-xs text-slate-300 mt-0.5">
              Mirrors your exact operation (HCF vs LCM, +, −, ÷), variable, and identity—building a
              4-tier mastery ladder with guided Easy steps and instant Trap-Catcher feedback.
            </p>
          </div>
        </div>

        {/* Rich Multi-Subtype Presets */}
        <div className="flex flex-wrap gap-1.5">
          {LADDER_PRESETS.map((preset) => (
            <button
              key={preset.label}
              type="button"
              disabled={isGenerating}
              onClick={() => void generateLadder(preset.question)}
              className="rounded-lg bg-[#0F172A] hover:bg-slate-900 border border-slate-700 hover:border-[#FACC15] px-2.5 py-1.5 text-xs font-semibold text-slate-200 transition disabled:opacity-50"
            >
              {preset.label}
            </button>
          ))}
        </div>

        {/* Question Input + In-Memory Photo-to-Ladder Snap */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void generateLadder();
          }}
          className="space-y-3"
        >
          <div className="flex flex-col sm:flex-row gap-2.5">
            <label htmlFor="ladder-question-input" className="sr-only">
              Math question to mirror into Easy to Boss HOTS problems
            </label>
            <input
              id="ladder-question-input"
              type="text"
              value={questionInput}
              onChange={(e) => setQuestionInput(e.target.value)}
              placeholder="Paste any question (e.g., Expand (y - 4)^2, HCF of 24 and 36, 3/4 - 1/6)..."
              style={{ fontFamily: "var(--font-mono), var(--font-deva), monospace" }}
              className="flex-1 rounded-xl bg-[#0F172A] border border-slate-700 px-3.5 py-3 text-sm text-white placeholder:text-slate-500"
            />
            <button
              type="submit"
              disabled={isGenerating || (!photoFile && questionInput.trim().length < 2)}
              className="shrink-0 inline-flex items-center justify-center gap-2 rounded-xl bg-[#FACC15] hover:bg-yellow-300 disabled:opacity-60 px-5 py-3 text-sm font-extrabold text-[#0F172A] shadow transition"
            >
              {isGenerating ? (
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
              ) : (
                <Sparkles className="w-4 h-4" aria-hidden="true" />
              )}
              <span>Build 4-Tier Ladder</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <input
              ref={photoInputRef}
              id="ladder-photo-input"
              type="file"
              accept="image/*"
              capture="environment"
              onChange={(e) => setPhotoFile(e.target.files?.[0] ?? null)}
              className="sr-only"
            />
            <button
              type="button"
              onClick={() => photoInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F172A] hover:bg-slate-900 border border-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-200 transition"
            >
              <Camera className="w-3.5 h-3.5 text-[#FACC15]" aria-hidden="true" />
              <span>Snap Textbook Question (In-Memory)</span>
            </button>

            {photoFile && (
              <span className="inline-flex items-center gap-1.5 rounded-lg bg-blue-500/20 border border-blue-400/40 px-2.5 py-1 text-xs text-blue-200">
                <span>{photoFile.name}</span>
                <button
                  type="button"
                  aria-label="Remove textbook photo"
                  onClick={() => {
                    setPhotoFile(null);
                    if (photoInputRef.current) photoInputRef.current.value = "";
                  }}
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </span>
            )}
          </div>
        </form>

        {errorMsg && (
          <div
            role="alert"
            className="rounded-xl bg-rose-950/80 border border-rose-500/50 px-3.5 py-2.5 text-xs text-rose-100 flex items-center gap-2"
          >
            <AlertCircle className="w-4 h-4 shrink-0 text-rose-300" aria-hidden="true" />
            <span>{errorMsg}</span>
          </div>
        )}
      </section>

      {/* Active 4-Tier Adaptive Ladder */}
      {activeSet && activeQuestion && (
        <section
          aria-label="Active 4-Tier Easy to Boss Practice Ladder"
          className="rounded-2xl bg-[#1E293B] border border-slate-700/90 overflow-hidden shadow-2xl"
        >
          {/* Header + Question DNA Strip + Star Counter */}
          <div className="bg-[#0F172A]/95 border-b border-slate-800 px-4 sm:px-6 py-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-full bg-[#3B82F6]/20 border border-[#3B82F6]/40 px-2.5 py-0.5 text-xs font-bold text-[#93C5FD]">
                    {activeSet.grade_level} • {activeSet.topic}
                  </span>
                  <span className="rounded-full bg-slate-800 px-2.5 py-0.5 text-[11px] font-semibold text-slate-300">
                    Set #{activeSet.variation_seed}
                  </span>
                </div>
                <p className="text-xs text-slate-400">
                  Mirrored from: <strong className="text-slate-100">{activeSet.source_question}</strong>
                </p>
              </div>

              <div className="flex items-center gap-2.5">
                <div
                  aria-label={`Earned ${activeSet.earnedStars} of ${activeSet.maxStars} stars`}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500/15 border border-amber-400/40 px-3 py-1.5 text-xs font-extrabold text-[#FACC15]"
                >
                  <Star className="w-4 h-4 fill-[#FACC15]" aria-hidden="true" />
                  <span>
                    {activeSet.earnedStars} / {activeSet.maxStars} ★
                  </span>
                </div>

                <button
                  type="button"
                  disabled={isGenerating}
                  onClick={() =>
                    void generateLadder(activeSet.source_question, activeSet.variation_seed + 1, {
                      sourceSessionId: activeSet.source_session_id ?? undefined,
                      gradeLevel: activeSet.grade_level,
                      topic: activeSet.topic,
                      misconceptionSlug: activeSet.misconception_slug,
                      misconceptionLabel: activeSet.misconception_label,
                    })
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#1E293B] hover:bg-slate-700 border border-slate-600 px-3 py-1.5 text-xs font-bold text-white transition"
                >
                  <RefreshCw
                    className={`w-3.5 h-3.5 text-[#FACC15] ${isGenerating ? "animate-spin" : ""}`}
                    aria-hidden="true"
                  />
                  <span>Generate Fresh Set</span>
                </button>
              </div>
            </div>

            {/* Detected Question DNA Badges */}
            {activeSet.dna?.tags?.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 pt-1">
                <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-emerald-300 mr-1">
                  <Dna className="w-3.5 h-3.5" aria-hidden="true" />
                  Detected DNA:
                </span>
                {activeSet.dna.tags.map((tag) => (
                  <span
                    key={tag}
                    className="rounded-md bg-emerald-950/60 border border-emerald-500/30 px-2 py-0.5 text-[11px] font-semibold text-emerald-200"
                  >
                    {tag}
                  </span>
                ))}
              </div>
            )}
          </div>

          <div className="p-4 sm:p-6 space-y-5">
            {/* 4-Tier Visual Stepper (Easy -> Medium -> Hard -> Boss HOTS) */}
            <div
              role="tablist"
              aria-label="Difficulty tiers Easy to Boss HOTS"
              className="grid grid-cols-2 sm:grid-cols-4 gap-2"
            >
              {activeSet.questions.map((q) => {
                const isSelected = q.level_order === activeQuestion.level_order;
                const isSolved = q.status === "solved";
                const style = difficultyStyle(q.difficulty);

                return (
                  <button
                    key={q.id}
                    type="button"
                    role="tab"
                    aria-selected={isSelected}
                    onClick={() => setSelectedOrder(q.level_order)}
                    className={`rounded-xl p-3 text-left border transition ${
                      isSelected
                        ? "bg-[#0F172A] border-[#FACC15] shadow-md"
                        : "bg-[#0F172A]/60 border-slate-700/80 hover:border-slate-500"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1 mb-1">
                      <span className={`text-[11px] font-extrabold uppercase flex items-center gap-1 ${style.tabColor}`}>
                        {q.difficulty === "boss" && <Crown className="w-3 h-3" aria-hidden="true" />}
                        {q.difficulty}
                      </span>
                      {isSolved ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-400" aria-label="Solved" />
                      ) : (
                        <span className="text-[10px] text-[#FACC15] font-bold">
                          {"★".repeat(q.stars)}
                        </span>
                      )}
                    </div>
                    <p className="text-xs font-semibold text-slate-200 line-clamp-1">{q.title}</p>
                  </button>
                );
              })}
            </div>

            {/* Active Question Interactive Arena */}
            {(() => {
              const badge = difficultyStyle(activeQuestion.difficulty);
              const fb = feedbackMap[activeQuestion.id];
              const isSolved = activeQuestion.status === "solved";
              const isRevealed = activeQuestion.status === "revealed";
              const hasScaffolds = activeQuestion.scaffold_steps.length > 0;
              const nextOrder =
                activeQuestion.level_order < activeSet.questions.length
                  ? ((activeQuestion.level_order + 1) as 2 | 3 | 4)
                  : null;

              return (
                <div
                  className={`rounded-2xl bg-[#0F172A] border-2 ${badge.border} p-4 sm:p-5 space-y-4`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-extrabold ${badge.pill}`}
                    >
                      {activeQuestion.difficulty === "boss" ? (
                        <Crown className="w-3.5 h-3.5" aria-hidden="true" />
                      ) : (
                        <Flame className="w-3.5 h-3.5" aria-hidden="true" />
                      )}
                      {badge.label}
                    </span>

                    <div className="flex items-center gap-2">
                      {hasScaffolds && !isSolved && (
                        <button
                          type="button"
                          onClick={() => setGuidedMode((v) => !v)}
                          aria-pressed={guidedMode}
                          className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-bold border transition ${
                            guidedMode
                              ? "bg-emerald-500/20 border-emerald-400/50 text-emerald-200"
                              : "bg-slate-800 border-slate-600 text-slate-300"
                          }`}
                        >
                          <ListChecks className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Guided Steps: {guidedMode ? "ON" : "OFF"}</span>
                        </button>
                      )}
                      <span className="text-xs text-slate-400 font-medium">
                        Tries: {activeQuestion.attempts} • {"★".repeat(activeQuestion.stars)}
                      </span>
                    </div>
                  </div>

                  {/* Problem Prompt */}
                  <div className="space-y-1.5">
                    <h3 className="text-sm font-bold text-slate-200">{activeQuestion.title}</h3>
                    <div className="rounded-xl bg-[#1E293B] border border-slate-700 p-4 text-base sm:text-lg text-white leading-relaxed">
                      <MathProse text={activeQuestion.problem_prompt} />
                    </div>
                  </div>

                  {/* Why Similar (KaTeX rendered!) */}
                  <p className="text-xs text-blue-200 bg-blue-950/40 border border-blue-500/30 rounded-xl px-3.5 py-2 flex items-start gap-2">
                    <BookOpen className="w-4 h-4 text-blue-400 shrink-0 mt-0.5" aria-hidden="true" />
                    <span>
                      <strong>Why this matches your question:</strong>{" "}
                      <MathProse text={activeQuestion.why_similar} />
                    </span>
                  </p>

                  {/* Interactive Guided Step-by-Step Builder (Easy / Medium scaffold) */}
                  {hasScaffolds && guidedMode && !isSolved && (
                    <div className="rounded-xl bg-emerald-950/30 border border-emerald-500/30 p-3.5 space-y-3">
                      <p className="text-xs font-extrabold text-emerald-300 flex items-center gap-1.5">
                        <ListChecks className="w-4 h-4" aria-hidden="true" />
                        <span>Step-by-Step Guided Builder (Build confidence piece by piece)</span>
                      </p>

                      {activeQuestion.scaffold_steps.map((step, idx) => {
                        const key = `${activeQuestion.id}:${idx}`;
                        const done = Boolean(scaffoldDone[key]);
                        const unlocked = idx === 0 || Boolean(scaffoldDone[`${activeQuestion.id}:${idx - 1}`]);
                        if (!unlocked) return null;

                        return (
                          <div
                            key={key}
                            className={`rounded-lg p-3 border space-y-2 ${
                              done
                                ? "bg-emerald-900/30 border-emerald-400/50"
                                : "bg-[#0F172A]/80 border-slate-700"
                            }`}
                          >
                            <div className="text-xs text-slate-100 font-medium">
                              <MathProse text={step.prompt} />
                            </div>
                            {done ? (
                              <div className="text-xs font-bold text-emerald-300 flex items-center gap-1.5">
                                <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                                <span>{scaffoldHints[key] ?? "Step locked in!"}</span>
                              </div>
                            ) : (
                              <div className="flex items-center gap-2">
                                <input
                                  type="text"
                                  value={scaffoldDrafts[key] ?? ""}
                                  onChange={(e) =>
                                    setScaffoldDrafts((prev) => ({ ...prev, [key]: e.target.value }))
                                  }
                                  placeholder={step.placeholder}
                                  style={{ fontFamily: "var(--font-mono), monospace" }}
                                  className="flex-1 rounded-lg bg-[#1E293B] border border-slate-600 px-3 py-1.5 text-xs text-white"
                                />
                                <button
                                  type="button"
                                  disabled={checkingStepKey === key || !(scaffoldDrafts[key] ?? "").trim()}
                                  onClick={() => void handleScaffoldCheck(activeQuestion, idx)}
                                  className="rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 px-3 py-1.5 text-xs font-extrabold text-slate-950 transition"
                                >
                                  {checkingStepKey === key ? "..." : "Check Step"}
                                </button>
                              </div>
                            )}
                            {!done && scaffoldHints[key] && (
                              <p className="text-[11px] text-amber-200">
                                <MathProse text={scaffoldHints[key]!} />
                              </p>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* Concept Hint + Worked Solution Reveal Controls */}
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center gap-3">
                      <button
                        type="button"
                        onClick={() =>
                          setOpenHints((prev) => ({
                            ...prev,
                            [activeQuestion.id]: !prev[activeQuestion.id],
                          }))
                        }
                        className="inline-flex items-center gap-1.5 text-xs font-bold text-[#FACC15] hover:underline"
                      >
                        <HelpCircle className="w-4 h-4" aria-hidden="true" />
                        <span>
                          {openHints[activeQuestion.id] ? "Hide Concept Hint" : "Need a Concept Hint?"}
                        </span>
                      </button>

                      {activeQuestion.canRevealSolution && (
                        <button
                          type="button"
                          disabled={revealingId === activeQuestion.id}
                          onClick={() => void handleRevealSolution(activeQuestion)}
                          className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-300 hover:text-white"
                        >
                          <Eye className="w-4 h-4" aria-hidden="true" />
                          <span>
                            {revealingId === activeQuestion.id
                              ? "Loading walkthrough..."
                              : "Show Worked Solution"}
                          </span>
                        </button>
                      )}
                    </div>

                    {openHints[activeQuestion.id] && (
                      <div className="rounded-xl bg-amber-950/40 border border-amber-500/30 px-3.5 py-2.5 text-xs text-amber-100">
                        <MathProse text={activeQuestion.hint} />
                      </div>
                    )}
                  </div>

                  {/* Final Answer Input with Live KaTeX Preview & Math Keypad */}
                  {!isSolved ? (
                    <MathInputBar
                      id={`ladder-ans-${activeQuestion.id}`}
                      value={answerDrafts[activeQuestion.id] ?? ""}
                      onChange={(val) =>
                        setAnswerDrafts((prev) => ({ ...prev, [activeQuestion.id]: val }))
                      }
                      onSubmit={(e) => void handleAnswerSubmit(e, activeQuestion)}
                      placeholder="Enter final answer (e.g., 12, 7/12, y^2 - 10y + 25, or 3, 4)..."
                      submitLabel="Check Answer"
                      isSubmitting={submittingId === activeQuestion.id}
                    />
                  ) : (
                    <div className="rounded-xl bg-emerald-950/60 border border-emerald-400/50 p-4 flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-2 text-emerald-300 font-extrabold text-sm">
                        <Award className="w-5 h-5 text-[#FACC15]" aria-hidden="true" />
                        <span>
                          {activeQuestion.difficulty === "boss"
                            ? "BOSS HOTS Conquered (+4★)!"
                            : `${activeQuestion.difficulty.toUpperCase()} Solved (+${activeQuestion.stars}★)!`}
                        </span>
                      </div>

                      {nextOrder ? (
                        <button
                          type="button"
                          onClick={() => setSelectedOrder(nextOrder)}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-[#FACC15] hover:bg-yellow-300 px-4 py-2 text-xs font-extrabold text-[#0F172A] transition"
                        >
                          <span>
                            {nextOrder === 2
                              ? "Level Up to MEDIUM (★★)"
                              : nextOrder === 3
                                ? "Level Up to HARD (★★★)"
                                : "Unlock Bonus BOSS HOTS (★★★★)"}
                          </span>
                          <ArrowRight className="w-4 h-4" aria-hidden="true" />
                        </button>
                      ) : (
                        <span className="text-xs font-bold text-[#FACC15]">
                          Full 4-Tier Mastery ({activeSet.earnedStars}/{activeSet.maxStars}★)
                        </span>
                      )}
                    </div>
                  )}

                  {/* 🎯 Trap-Catcher Wrong-Answer Diagnosis OR Standard Feedback */}
                  {fb && !fb.correct && (
                    <div
                      role="status"
                      className={`rounded-xl p-3.5 space-y-2.5 border ${
                        fb.trapCaught
                          ? "bg-amber-950/70 border-amber-400/70 text-amber-100"
                          : "bg-slate-800/90 border-slate-600 text-amber-200"
                      }`}
                    >
                      {fb.trapCaught && (
                        <div className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-[#FACC15]">
                          <Target className="w-4 h-4" aria-hidden="true" />
                          <span>Misconception Trap Caught!</span>
                        </div>
                      )}
                      <div className="text-xs sm:text-sm leading-relaxed">
                        <MathProse text={fb.message} />
                      </div>

                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        {fb.trapCaught && onBridgeToClassmate && (
                          <button
                            type="button"
                            onClick={() =>
                              onBridgeToClassmate(activeQuestion.problem_prompt, fb.submittedAnswer)
                            }
                            className="inline-flex items-center gap-1.5 rounded-lg bg-[#3B82F6] hover:bg-blue-500 px-3 py-1.5 text-xs font-bold text-white transition"
                          >
                            <MessageSquareHeart className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Teach Riya This Exact Slip →</span>
                          </button>
                        )}

                        {fb.adaptiveRecommendation === "step_down_warmup" &&
                          activeQuestion.level_order > 1 && (
                            <button
                              type="button"
                              onClick={() => setSelectedOrder(1)}
                              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/40 px-3 py-1.5 text-xs font-bold text-emerald-200 transition"
                            >
                              <ArrowDownCircle className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>Step Down to Guided Easy Warmup</span>
                            </button>
                          )}
                      </div>
                    </div>
                  )}

                  {/* Worked Solution (revealed ONLY after solved or >= 2 attempts reveal) */}
                  {(isSolved || isRevealed) && activeQuestion.step_by_step_solution && (
                    <div className="rounded-xl bg-slate-900 border border-slate-700 p-4 space-y-1">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-300">
                        Step-by-Step Worked Solution
                      </p>
                      <div className="text-xs sm:text-sm text-slate-200 leading-relaxed">
                        <MathProse text={activeQuestion.step_by_step_solution} />
                      </div>
                    </div>
                  )}
                </div>
              );
            })()}
          </div>
        </section>
      )}

      {/* Recent Ladders History */}
      {recentSets.length > 0 && (
        <section
          aria-label="Recent practice ladders"
          className="rounded-2xl bg-[#1E293B]/80 border border-slate-800 p-4 space-y-2.5"
        >
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
            Your Recent Practice Ladders
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {recentSets.slice(0, 4).map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => {
                  onSetActive(s);
                  setSelectedOrder(1);
                }}
                className={`rounded-xl p-3 text-left border transition ${
                  activeSet?.id === s.id
                    ? "bg-[#0F172A] border-[#FACC15]"
                    : "bg-[#0F172A]/60 border-slate-800 hover:border-slate-600"
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-[11px] font-bold mb-0.5">
                  <span className="text-[#60A5FA]">
                    {s.grade_level} • {s.topic}
                  </span>
                  <span className="text-[#FACC15]">
                    {s.earnedStars}/{s.maxStars} ★
                  </span>
                </div>
                <p className="text-xs text-slate-200 truncate">{s.source_question}</p>
              </button>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
