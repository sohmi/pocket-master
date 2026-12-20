"use client";

import React, { useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  Award,
  BookOpen,
  CalendarClock,
  Camera,
  CheckCircle2,
  Clock,
  Flame,
  Loader2,
  Mic,
  MicOff,
  Play,
  Sparkles,
  Target,
  X,
} from "lucide-react";
import { MathProse } from "@/components/MathText";
import { compressImageInMemory } from "@/lib/compress-image";
import type { SupportedLanguage } from "@/lib/samples";
import type {
  ChapterMasteryItem,
  ClientNotebookDto,
  NotebookDifficulty,
  PlayableRecheckItem,
  StudentDashboardDto,
} from "@/server/services/notebook-service";

const QUICK_NOTEBOOK_STARTERS: ReadonlyArray<{
  id: string;
  grade: string;
  topic: string;
  label: string;
  prompt: string;
}> = [
  {
    id: "nb-c6-lcm",
    grade: "Class 6",
    topic: "LCM & HCF",
    label: "Class 6 • LCM of 12 & 18",
    prompt: "Find the LCM of 12 and 18",
  },
  {
    id: "nb-c7-frac",
    grade: "Class 7",
    topic: "Fractions",
    label: "Class 7 • 1/2 + 1/3",
    prompt: "Calculate 1/2 + 1/3 in simplest form",
  },
  {
    id: "nb-c8-lin",
    grade: "Class 8",
    topic: "Linear Equations",
    label: "Class 8 • 3(x - 2) = x + 6",
    prompt: "Solve for x: 3(x - 2) = x + 6",
  },
  {
    id: "nb-c9-alg",
    grade: "Class 9",
    topic: "Algebraic Identities",
    label: "Class 9 • Expand (x + 3)²",
    prompt: "Expand (x + 3)^2",
  },
  {
    id: "nb-c10-trig",
    grade: "Class 10",
    topic: "Trigonometry",
    label: "Class 10 • sin(30°) + cos(60°)",
    prompt: "Evaluate sin(30°) + cos(60°)",
  },
];

function formatRelativeDue(iso: string): string {
  const diffMs = new Date(iso).getTime() - Date.now();
  if (diffMs <= 0) return "Due Now";
  const hours = Math.round(diffMs / 3_600_000);
  if (hours < 24) return `In ${Math.max(1, hours)}h`;
  const days = Math.round(hours / 24);
  return `In ${days}d`;
}

export interface StudentDashboardHomeProps {
  dashboard: StudentDashboardDto;
  studentClass: string;
  language: SupportedLanguage;
  isListening: boolean;
  onToggleMic: (onTranscript: (text: string) => void) => void;
  onOpenNotebook: (nb: ClientNotebookDto) => void;
  onErrorToast: (msg: string) => void;
}

export function StudentDashboardHome({
  dashboard,
  studentClass,
  language,
  isListening,
  onToggleMic,
  onOpenNotebook,
  onErrorToast,
}: StudentDashboardHomeProps) {
  const [customPrompt, setCustomPrompt] = useState<string>("");
  const [selectedImage, setSelectedImage] = useState<File | null>(null);
  const [launchingKey, setLaunchingKey] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const isBusy = launchingKey !== null;

  const startCustomOrPhotoNotebook = async (overridePrompt?: string, key = "custom") => {
    const promptText = (overridePrompt ?? customPrompt).trim();
    if (!selectedImage && !promptText) {
      onErrorToast("Type a math problem, snap a photo, or tap a chapter below to start.");
      return;
    }

    setLaunchingKey(key);
    try {
      let res: Response;
      if (selectedImage && !overridePrompt) {
        const compressed = await compressImageInMemory(selectedImage);
        const form = new FormData();
        form.set("language", language);
        if (promptText) form.set("rawPrompt", promptText);
        form.set("image", compressed);
        res = await fetch("/api/notebooks", { method: "POST", body: form });
      } else {
        res = await fetch("/api/notebooks", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            rawPrompt: promptText,
            gradeHint: studentClass,
            language,
          }),
        });
      }

      const payload = (await res.json()) as {
        notebook?: ClientNotebookDto;
        error?: { message?: string };
      };
      if (!res.ok || !payload.notebook) {
        throw new Error(payload.error?.message ?? "Could not open math notebook.");
      }

      setSelectedImage(null);
      setCustomPrompt("");
      onOpenNotebook(payload.notebook);
    } catch (err) {
      onErrorToast(err instanceof Error ? err.message : "Failed to start notebook.");
    } finally {
      setLaunchingKey(null);
    }
  };

  const startChapterNotebook = async (
    chapter: ChapterMasteryItem,
    difficultyOverride?: NotebookDifficulty,
  ) => {
    const key = `chapter:${chapter.topic}`;
    setLaunchingKey(key);
    try {
      const res = await fetch("/api/notebooks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          topicHint: chapter.topic,
          gradeHint: studentClass || chapter.gradeLevel,
          difficultyHint: difficultyOverride ?? chapter.recommendedDifficulty,
          language,
        }),
      });
      const payload = (await res.json()) as {
        notebook?: ClientNotebookDto;
        error?: { message?: string };
      };
      if (!res.ok || !payload.notebook) {
        throw new Error(payload.error?.message ?? "Could not generate chapter problem.");
      }
      onOpenNotebook(payload.notebook);
    } catch (err) {
      onErrorToast(err instanceof Error ? err.message : "Could not start chapter practice.");
    } finally {
      setLaunchingKey(null);
    }
  };

  const launchPlayableRecheck = async (item: PlayableRecheckItem) => {
    const key = `recheck:${item.sessionId}`;
    setLaunchingKey(key);
    try {
      const res = await fetch("/api/notebooks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          recheckSessionId: item.sessionId,
          language,
        }),
      });
      const payload = (await res.json()) as {
        notebook?: ClientNotebookDto;
        error?: { message?: string };
      };
      if (!res.ok || !payload.notebook) {
        throw new Error(payload.error?.message ?? "Could not launch 3-day recheck.");
      }
      onOpenNotebook(payload.notebook);
    } catch (err) {
      onErrorToast(err instanceof Error ? err.message : "Failed to launch recheck.");
    } finally {
      setLaunchingKey(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* 1. Persistent KPI Progress Strip */}
      <section
        aria-label="Student mastery overview"
        className="grid grid-cols-2 sm:grid-cols-4 gap-2.5"
      >
        <div className="rounded-2xl bg-[#1E293B] border border-slate-800 px-4 py-3">
          <div className="text-[11px] font-semibold text-slate-400">Problems Mastered</div>
          <div className="mt-1 text-xl font-extrabold text-white flex items-center gap-1.5">
            <Award className="w-4 h-4 text-emerald-400" aria-hidden="true" />
            <span>{dashboard.stats.totalSolved}</span>
          </div>
        </div>

        <div className="rounded-2xl bg-[#1E293B] border border-slate-800 px-4 py-3">
          <div className="text-[11px] font-semibold text-slate-400">Zero-Slip Solves</div>
          <div className="mt-1 text-xl font-extrabold text-emerald-300 flex items-center gap-1.5">
            <Flame className="w-4 h-4 text-[#FACC15]" aria-hidden="true" />
            <span>{dashboard.stats.cleanZeroSlipSolves}</span>
          </div>
        </div>

        <div className="rounded-2xl bg-[#1E293B] border border-slate-800 px-4 py-3">
          <div className="text-[11px] font-semibold text-slate-400">Saved Notebooks</div>
          <div className="mt-1 text-xl font-extrabold text-sky-300 flex items-center gap-1.5">
            <BookOpen className="w-4 h-4 text-sky-400" aria-hidden="true" />
            <span>{dashboard.stats.activeCount}</span>
          </div>
        </div>

        <div
          className={`rounded-2xl border px-4 py-3 ${
            dashboard.stats.dueRechecksCount > 0
              ? "bg-amber-950/40 border-[#FACC15]/60"
              : "bg-[#1E293B] border-slate-800"
          }`}
        >
          <div className="text-[11px] font-semibold text-slate-300">3-Day Rechecks Due</div>
          <div className="mt-1 text-xl font-extrabold text-[#FACC15] flex items-center gap-1.5">
            <CalendarClock className="w-4 h-4 text-[#FACC15]" aria-hidden="true" />
            <span>{dashboard.stats.dueRechecksCount}</span>
          </div>
        </div>
      </section>

      {/* 2. Hero Launcher: Open Any Math Problem on the Step-by-Step Notebook */}
      <section
        aria-labelledby="notebook-launcher-heading"
        className="rounded-2xl bg-gradient-to-br from-[#1E293B] via-[#172238] to-[#0F172A] border border-slate-700/90 p-5 sm:p-6 space-y-4 shadow-xl"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <span className="text-[11px] font-extrabold uppercase tracking-widest text-[#FACC15]">
              Interactive Step-by-Step Scratchpad
            </span>
            <h2 id="notebook-launcher-heading" className="text-lg sm:text-xl font-extrabold text-white mt-0.5">
              Solve Any Math Problem Line-by-Line
            </h2>
          </div>
          <span className="text-[11px] text-emerald-300 bg-emerald-950/60 border border-emerald-500/30 rounded-full px-2.5 py-0.5">
            Photos processed strictly in-memory
          </span>
        </div>

        <p className="text-xs sm:text-sm text-slate-300">
          Type any homework question, snap a textbook photo, or tap a starter below. Write your steps line-by-line—Pocket Master checks every step in real time, catches slips before they snowball, and adapts your next question automatically.
        </p>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void startCustomOrPhotoNotebook();
          }}
          className="space-y-3"
        >
          <div className="flex flex-col sm:flex-row gap-2.5">
            <label htmlFor="dashboard-problem-input" className="sr-only">
              Type any Class 6 to 10 math problem
            </label>
            <input
              id="dashboard-problem-input"
              type="text"
              value={customPrompt}
              onChange={(e) => setCustomPrompt(e.target.value)}
              placeholder="e.g., Solve 3(x - 2) = x + 6, Expand (2x - 5)^2, or Find LCM of 24 and 36..."
              className="flex-1 rounded-xl bg-[#0F172A] border border-slate-600 px-4 py-3 text-sm text-white placeholder:text-slate-400"
            />
            <button
              type="submit"
              disabled={isBusy || (!customPrompt.trim() && !selectedImage)}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#FACC15] hover:bg-yellow-300 disabled:opacity-50 text-[#0F172A] font-extrabold text-sm px-5 py-3 transition shrink-0"
            >
              {launchingKey === "custom" ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                  <span>Opening Notebook...</span>
                </>
              ) : (
                <>
                  <span>Open on Notebook</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </>
              )}
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              onChange={(e) => setSelectedImage(e.target.files?.[0] ?? null)}
              className="sr-only"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F172A] hover:bg-slate-900 border border-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-200 transition"
            >
              <Camera className="w-3.5 h-3.5 text-[#FACC15]" aria-hidden="true" />
              <span>Snap Problem Photo</span>
            </button>

            <button
              type="button"
              onClick={() =>
                onToggleMic((spoken) =>
                  setCustomPrompt((prev) => (prev ? `${prev} ${spoken}` : spoken)),
                )
              }
              className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                isListening
                  ? "bg-rose-500 text-white animate-pulse"
                  : "bg-[#0F172A] border border-slate-700 text-[#FACC15] hover:border-[#FACC15]"
              }`}
            >
              {isListening ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
              <span>{isListening ? "Listening..." : "Voice"}</span>
            </button>

            {selectedImage && (
              <span className="inline-flex items-center gap-1.5 rounded-lg bg-blue-500/20 border border-blue-400/40 px-2.5 py-1 text-xs text-blue-200">
                <span>{selectedImage.name}</span>
                <button
                  type="button"
                  aria-label="Remove image"
                  onClick={() => {
                    setSelectedImage(null);
                    if (fileInputRef.current) fileInputRef.current.value = "";
                  }}
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </span>
            )}
          </div>
        </form>

        {/* Quick Class 6–10 Starter Chips */}
        <div className="pt-1 space-y-2">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
            1-Tap Starter Problems:
          </div>
          <div className="flex flex-wrap gap-2">
            {QUICK_NOTEBOOK_STARTERS.map((starter) => {
              const loadingThis = launchingKey === starter.id;
              return (
                <button
                  key={starter.id}
                  type="button"
                  disabled={isBusy}
                  onClick={() => void startCustomOrPhotoNotebook(starter.prompt, starter.id)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F172A] hover:bg-slate-900 border border-slate-700 hover:border-[#FACC15] px-3 py-1.5 text-xs font-semibold text-slate-200 transition disabled:opacity-50"
                >
                  {loadingThis ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-[#FACC15]" />
                  ) : (
                    <Sparkles className="w-3.5 h-3.5 text-[#FACC15]" aria-hidden="true" />
                  )}
                  <span>{starter.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* 3. Playable 3-Day Spaced Rechecks (Due Now + Upcoming) */}
      {(dashboard.dueRechecks.length > 0 || dashboard.upcomingRechecks.length > 0) && (
        <section
          aria-labelledby="rechecks-heading"
          className={`rounded-2xl border p-5 space-y-4 ${
            dashboard.dueRechecks.length > 0
              ? "bg-amber-950/25 border-[#FACC15]/50"
              : "bg-[#1E293B]/80 border-slate-800"
          }`}
        >
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2">
              <CalendarClock className="w-4 h-4 text-[#FACC15]" aria-hidden="true" />
              <h2 id="rechecks-heading" className="text-base font-extrabold text-white">
                Playable 3-Day Spaced Rechecks
              </h2>
            </div>
            {dashboard.dueRechecks.length > 0 && (
              <span className="rounded-full bg-[#FACC15] text-[#0F172A] px-2.5 py-0.5 text-[11px] font-extrabold">
                {dashboard.dueRechecks.length} Due Right Now
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {[...dashboard.dueRechecks, ...dashboard.upcomingRechecks.slice(0, 2)].map((item) => {
              const loadingThis = launchingKey === `recheck:${item.sessionId}`;
              return (
                <div
                  key={item.sessionId}
                  className={`rounded-xl p-3.5 border flex flex-col justify-between gap-3 ${
                    item.isDueNow
                      ? "bg-[#0F172A] border-[#FACC15]/60"
                      : "bg-[#0F172A]/75 border-slate-800"
                  }`}
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-bold text-[#60A5FA]">
                        {item.gradeLevel} • {item.topic}
                      </span>
                      <span
                        className={`text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full ${
                          item.isDueNow
                            ? "bg-[#FACC15]/20 text-[#FACC15] border border-[#FACC15]/40"
                            : "bg-slate-800 text-slate-300"
                        }`}
                      >
                        {formatRelativeDue(item.recheckDueAt)}
                      </span>
                    </div>
                    <div className="text-xs font-semibold text-amber-200">
                      Trap to beat: {item.misconceptionLabel}
                    </div>
                    <div className="text-xs text-slate-300">
                      Original: <MathProse text={`$${item.extractedProblem.replace(/^\$+|\$+$/g, "")}$`} />
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => void launchPlayableRecheck(item)}
                    className={`w-full inline-flex items-center justify-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-extrabold transition disabled:opacity-50 ${
                      item.isDueNow
                        ? "bg-[#FACC15] hover:bg-yellow-300 text-[#0F172A]"
                        : "bg-[#1E293B] hover:bg-slate-700 text-slate-100 border border-slate-700"
                    }`}
                  >
                    {loadingThis ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Play className="w-3.5 h-3.5" aria-hidden="true" />
                    )}
                    <span>{item.isDueNow ? "Play 3-Day Recheck Now" : "Practice Early"}</span>
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* 4. Continue Where You Left Off (Persistent In-Progress Notebooks) */}
      {dashboard.activeNotebooks.length > 0 && (
        <section aria-labelledby="resume-notebooks-heading" className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2
              id="resume-notebooks-heading"
              className="text-base font-extrabold text-white flex items-center gap-2"
            >
              <Clock className="w-4 h-4 text-sky-400" aria-hidden="true" />
              <span>Continue Where You Left Off</span>
            </h2>
            <span className="text-xs text-slate-400">Saved automatically across refreshes</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {dashboard.activeNotebooks.map((nb) => {
              const lastStep = nb.steps[nb.steps.length - 1];
              const hasOpenSlip = lastStep?.verdict === "slip";
              return (
                <button
                  key={nb.id}
                  type="button"
                  onClick={() => onOpenNotebook(nb)}
                  className="text-left rounded-2xl bg-[#1E293B] hover:bg-slate-800 border border-slate-700 hover:border-sky-400 p-4 transition flex flex-col justify-between gap-3 group"
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-bold text-[#60A5FA]">
                        {nb.grade_level} • {nb.topic}
                      </span>
                      <span className="text-[10px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded bg-[#0F172A] text-slate-300 border border-slate-700">
                        {nb.difficulty}
                      </span>
                    </div>

                    <div className="text-sm font-bold text-white line-clamp-2">
                      <MathProse text={nb.problem_prompt} />
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-700/70 text-xs">
                    <span className={hasOpenSlip ? "text-amber-300 font-semibold" : "text-slate-400"}>
                      {nb.steps.length === 0
                        ? "Not started yet"
                        : hasOpenSlip
                          ? `Slip caught on Step #${lastStep.step_number}`
                          : `${nb.steps.length} step(s) written`}
                    </span>
                    <span className="inline-flex items-center gap-1 font-extrabold text-[#FACC15] group-hover:translate-x-0.5 transition">
                      <span>Resume</span>
                      <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* 5. NCERT Chapter Mastery Radar */}
      <section aria-labelledby="chapter-mastery-heading" className="space-y-3">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <h2
            id="chapter-mastery-heading"
            className="text-base font-extrabold text-white flex items-center gap-2"
          >
            <Target className="w-4 h-4 text-[#FACC15]" aria-hidden="true" />
            <span>NCERT Chapter Mastery Radar ({studentClass})</span>
          </h2>
          <span className="text-xs text-slate-400">
            Adapts difficulty from Easy → Boss based on zero-slip accuracy
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {dashboard.chapterMastery.map((ch) => {
            const loadingThis = launchingKey === `chapter:${ch.topic}`;
            return (
              <div
                key={ch.topic}
                className="rounded-2xl bg-[#1E293B] border border-slate-800 p-4 space-y-3 flex flex-col justify-between"
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-extrabold text-white">{ch.topic}</h3>
                      <p className="text-[11px] text-slate-400">
                        {ch.solvedCount} mastered • {ch.cleanSolveCount} zero-slip
                      </p>
                    </div>

                    {ch.needsAttention ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-950/80 border border-amber-400/50 px-2.5 py-0.5 text-[10px] font-bold text-amber-200">
                        <AlertTriangle className="w-3 h-3 text-[#FACC15]" aria-hidden="true" />
                        <span>Weak-Spot Radar</span>
                      </span>
                    ) : ch.masteryPct >= 60 ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-950/80 border border-emerald-500/40 px-2.5 py-0.5 text-[10px] font-bold text-emerald-300">
                        <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                        <span>Strong</span>
                      </span>
                    ) : null}
                  </div>

                  {/* Progress Bar */}
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-slate-400 font-medium">Mastery</span>
                      <span className="font-extrabold text-slate-200">{ch.masteryPct}%</span>
                    </div>
                    <div className="h-2 rounded-full bg-[#0F172A] overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all ${
                          ch.masteryPct >= 70
                            ? "bg-emerald-400"
                            : ch.masteryPct >= 35
                              ? "bg-[#3B82F6]"
                              : "bg-[#FACC15]"
                        }`}
                        style={{ width: `${Math.max(6, ch.masteryPct)}%` }}
                      />
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => void startChapterNotebook(ch)}
                  className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#0F172A] hover:bg-slate-900 border border-slate-700 hover:border-[#FACC15] px-3.5 py-2 text-xs font-extrabold text-slate-100 transition disabled:opacity-50"
                >
                  {loadingThis ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-[#FACC15]" />
                  ) : (
                    <Sparkles className="w-3.5 h-3.5 text-[#FACC15]" aria-hidden="true" />
                  )}
                  <span>Practice {ch.recommendedDifficulty.toUpperCase()} Problem →</span>
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {/* 6. Recent Solved Notebooks */}
      {dashboard.recentSolved.length > 0 && (
        <section aria-labelledby="recent-solved-heading" className="space-y-2.5">
          <h2 id="recent-solved-heading" className="text-xs font-extrabold uppercase tracking-wider text-slate-400">
            Recently Mastered Notebooks
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {dashboard.recentSolved.map((nb) => (
              <button
                key={nb.id}
                type="button"
                onClick={() => onOpenNotebook(nb)}
                className="text-left rounded-xl bg-[#1E293B]/60 hover:bg-[#1E293B] border border-slate-800 hover:border-emerald-500/40 px-3.5 py-2.5 flex items-center justify-between gap-2 transition"
              >
                <div className="min-w-0">
                  <div className="text-[11px] font-semibold text-emerald-300">
                    ✓ {nb.topic} ({nb.difficulty.toUpperCase()})
                  </div>
                  <div className="text-xs text-slate-200 truncate">
                    <MathProse text={nb.problem_prompt} />
                  </div>
                </div>
                <span className="text-[11px] font-bold text-slate-400 shrink-0">
                  {nb.slip_count === 0 ? "0 slips" : `${nb.slip_count} slip`}
                </span>
              </button>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
