"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Award,
  CheckCircle2,
  Edit3,
  Lightbulb,
  Loader2,
  MessageSquareHeart,
  Mic,
  MicOff,
  Send,
  ShieldAlert,
  Sparkles,
  Volume2,
  X,
} from "lucide-react";
import { MathFormula, MathProse } from "@/components/MathText";
import { MathInputBar, toPreviewLatex } from "@/components/student/MathInputBar";
import type { SupportedLanguage } from "@/lib/samples";
import type {
  AdaptationPreview,
  ClientNotebookDto,
  NotebookDifficulty,
} from "@/server/services/notebook-service";
import type { ClientSessionDto } from "@/server/services/session-service";

function getDifficultyBadgeStyle(diff: NotebookDifficulty): string {
  switch (diff) {
    case "easy":
      return "bg-emerald-950/80 text-emerald-300 border-emerald-500/40";
    case "medium":
      return "bg-sky-950/80 text-sky-300 border-sky-500/40";
    case "hard":
      return "bg-amber-950/80 text-amber-300 border-amber-500/40";
    case "boss":
      return "bg-fuchsia-950/80 text-fuchsia-300 border-fuchsia-500/40";
  }
}

function getSourceLabel(source: ClientNotebookDto["source_type"]): string {
  switch (source) {
    case "recheck":
      return "3-Day Spaced Recheck";
    case "adaptive":
      return "Adaptive Next Step";
    case "chapter":
      return "NCERT Chapter Practice";
    default:
      return "Custom Notebook";
  }
}

function computeAdaptationPreview(
  difficulty: NotebookDifficulty,
  slipCount: number,
): AdaptationPreview {
  if (slipCount === 0) {
    const nextDifficulty: NotebookDifficulty =
      difficulty === "easy" ? "medium" : difficulty === "medium" ? "hard" : "boss";
    return {
      mode: "level_up",
      nextDifficulty,
      headline:
        difficulty === "boss"
          ? "Zero-Slip BOSS Mastery! Ready for a fresh Boss challenge?"
          : `Clean Zero-Slip Solve! Leveling up to ${nextDifficulty.toUpperCase()}`,
      subtext:
        "Every line was mathematically sound with zero slips—your next question steps up in difficulty.",
    };
  }
  return {
    mode: "targeted_twin",
    nextDifficulty: difficulty,
    headline: "Slip Caught & Fixed! Next Up: Targeted Twin",
    subtext:
      "Because a mid-problem slip was caught, your next question mirrors this exact trap with fresh numbers so you lock in a clean zero-slip solve.",
  };
}

export interface NotebookCanvasProps {
  notebook: ClientNotebookDto;
  language: SupportedLanguage;
  isListening: boolean;
  onToggleMic: (onTranscript: (text: string) => void) => void;
  onSpeak: (text: string) => void;
  onBackToDashboard: () => void;
  onNotebookUpdated: (next: ClientNotebookDto) => void;
  onNotifyHeatmap: () => void;
  onErrorToast: (msg: string) => void;
}

export function NotebookCanvas({
  notebook,
  language,
  isListening,
  onToggleMic,
  onSpeak,
  onBackToDashboard,
  onNotebookUpdated,
  onNotifyHeatmap,
  onErrorToast,
}: NotebookCanvasProps) {
  const [stepDraft, setStepDraft] = useState<string>("");
  const [editingStepNumber, setEditingStepNumber] = useState<number | null>(null);
  const [editDraft, setEditDraft] = useState<string>("");
  const [isCheckingStep, setIsCheckingStep] = useState<boolean>(false);
  const [disputingStepId, setDisputingStepId] = useState<string | null>(null);
  const [isAdaptingNext, setIsAdaptingNext] = useState<boolean>(false);
  const [showHint, setShowHint] = useState<boolean>(false);
  const [busyRetryState, setBusyRetryState] = useState<{
    stepNumber: number;
    rawInput: string;
    autoRetried: boolean;
  } | null>(null);
  const autoRetryTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearAutoRetryTimer = useCallback(() => {
    if (autoRetryTimerRef.current) {
      clearTimeout(autoRetryTimerRef.current);
      autoRetryTimerRef.current = null;
    }
  }, []);

  useEffect(() => clearAutoRetryTimer, [clearAutoRetryTimer]);

  // Optional inline Riya (Confused Classmate) side-helper drawer when a slip occurs
  const [riyaOpen, setRiyaOpen] = useState<boolean>(false);
  const [riyaSession, setRiyaSession] = useState<ClientSessionDto | null>(null);
  const [isLoadingRiya, setIsLoadingRiya] = useState<boolean>(false);
  const [riyaChatInput, setRiyaChatInput] = useState<string>("");
  const [isSendingRiyaChat, setIsSendingRiyaChat] = useState<boolean>(false);

  // Reset local drafts whenever switching to a new notebook ID
  useEffect(() => {
    const trailingSlip = [...notebook.steps].reverse().find((s) => s.verdict === "slip");
    if (notebook.status === "in_progress" && trailingSlip) {
      setEditingStepNumber(trailingSlip.step_number);
      setEditDraft(trailingSlip.raw_input);
    } else {
      setEditingStepNumber(null);
      setEditDraft("");
    }
    setStepDraft("");
    setShowHint(false);
    setRiyaOpen(false);
    setRiyaSession(null);
    setBusyRetryState(null);
    clearAutoRetryTimer();
  }, [notebook.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const nextStepNumber = useMemo(() => {
    if (notebook.steps.length === 0) return 1;
    return Math.max(...notebook.steps.map((s) => s.step_number)) + 1;
  }, [notebook.steps]);

  const adaptationPreview = useMemo(
    () => computeAdaptationPreview(notebook.difficulty, notebook.slip_count),
    [notebook.difficulty, notebook.slip_count],
  );

  const submitStepLine = async (
    stepNumber: number,
    rawInput: string,
    isAutoRetry = false,
  ) => {
    const trimmed = rawInput.trim();
    if (!trimmed || isCheckingStep) return;

    clearAutoRetryTimer();
    setIsCheckingStep(true);
    try {
      const res = await fetch(`/api/notebooks/${encodeURIComponent(notebook.id)}/steps`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          stepNumber,
          rawInput: trimmed,
          language,
        }),
      });
      const payload = (await res.json()) as {
        step?: ClientNotebookDto["steps"][number];
        notebook?: ClientNotebookDto;
        error?: { code?: string; message?: string };
      };
      if (!res.ok || !payload.notebook || !payload.step) {
        const errCode = payload.error?.code;
        if (
          res.status === 429 ||
          res.status === 503 ||
          errCode === "AI_RATE_LIMITED" ||
          errCode === "AI_SERVICE_UNAVAILABLE"
        ) {
          // Keep the student's typed line intact, show busy banner, and auto-retry once after 3s
          setBusyRetryState({
            stepNumber,
            rawInput: trimmed,
            autoRetried: isAutoRetry,
          });
          if (!isAutoRetry) {
            autoRetryTimerRef.current = setTimeout(() => {
              void submitStepLine(stepNumber, trimmed, true);
            }, 3000);
          }
          return;
        }
        throw new Error(payload.error?.message ?? "Could not verify math step right now.");
      }

      setBusyRetryState(null);
      onNotebookUpdated(payload.notebook);

      if (payload.step.verdict === "slip") {
        // Keep focus right on the faulty line so the student can revise it immediately
        setEditingStepNumber(payload.step.step_number);
        setEditDraft(payload.step.raw_input);
        onNotifyHeatmap();
      } else {
        setEditingStepNumber(null);
        setEditDraft("");
        setStepDraft("");
        if (payload.step.verdict === "solved") {
          onNotifyHeatmap();
        }
      }
    } catch (err) {
      onErrorToast(err instanceof Error ? err.message : "Failed to verify step.");
    } finally {
      setIsCheckingStep(false);
    }
  };

  const handleNewStepSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void submitStepLine(nextStepNumber, stepDraft);
  };

  const handleEditStepSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (editingStepNumber === null) return;
    void submitStepLine(editingStepNumber, editDraft);
  };

  const handleDisputeSlip = async (stepId: string) => {
    if (disputingStepId) return;
    setDisputingStepId(stepId);
    try {
      const res = await fetch(`/api/notebooks/${encodeURIComponent(notebook.id)}/steps`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ stepId }),
      });
      const payload = (await res.json()) as {
        notebook?: ClientNotebookDto;
        error?: { message?: string };
      };
      if (!res.ok || !payload.notebook) {
        throw new Error(payload.error?.message ?? "Could not record dispute.");
      }
      onNotebookUpdated(payload.notebook);
    } catch (err) {
      onErrorToast(err instanceof Error ? err.message : "Could not flag step.");
    } finally {
      setDisputingStepId(null);
    }
  };

  const handleGenerateAdaptiveNext = async () => {
    if (isAdaptingNext) return;
    setIsAdaptingNext(true);
    try {
      const res = await fetch(`/api/notebooks/${encodeURIComponent(notebook.id)}/next`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ language }),
      });
      const payload = (await res.json()) as {
        notebook?: ClientNotebookDto;
        error?: { message?: string };
      };
      if (!res.ok || !payload.notebook) {
        throw new Error(payload.error?.message ?? "Could not generate adaptive question.");
      }
      onNotebookUpdated(payload.notebook);
    } catch (err) {
      onErrorToast(err instanceof Error ? err.message : "Adaptive question generation failed.");
    } finally {
      setIsAdaptingNext(false);
    }
  };

  const openRiyaHelper = async () => {
    if (!notebook.linked_session_id) return;
    setRiyaOpen(true);
    if (riyaSession?.id === notebook.linked_session_id) return;

    setIsLoadingRiya(true);
    try {
      const res = await fetch(`/api/sessions/${encodeURIComponent(notebook.linked_session_id)}`, {
        cache: "no-store",
      });
      const payload = (await res.json()) as {
        session?: ClientSessionDto;
        error?: { message?: string };
      };
      if (!res.ok || !payload.session) {
        throw new Error(payload.error?.message ?? "Could not open classmate helper.");
      }
      setRiyaSession(payload.session);
    } catch (err) {
      onErrorToast(err instanceof Error ? err.message : "Could not load Riya chat.");
    } finally {
      setIsLoadingRiya(false);
    }
  };

  const sendRiyaMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!notebook.linked_session_id || !riyaChatInput.trim() || isSendingRiyaChat) return;

    const outgoing = riyaChatInput.trim();
    setRiyaChatInput("");
    setIsSendingRiyaChat(true);
    try {
      const res = await fetch(
        `/api/sessions/${encodeURIComponent(notebook.linked_session_id)}/chat`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ message: outgoing, language }),
        },
      );
      const payload = (await res.json()) as {
        session?: ClientSessionDto;
        error?: { message?: string };
      };
      if (!res.ok || !payload.session) {
        setRiyaChatInput(outgoing);
        throw new Error(payload.error?.message ?? "Riya could not reply right now.");
      }
      setRiyaSession(payload.session);
      onNotifyHeatmap();
    } catch (err) {
      onErrorToast(err instanceof Error ? err.message : "Could not send reply to Riya.");
    } finally {
      setIsSendingRiyaChat(false);
    }
  };

  return (
    <section aria-label="Interactive step-by-step math notebook" className="space-y-4">
      {/* Top Notebook Navigation & Meta Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <button
          type="button"
          onClick={onBackToDashboard}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#1E293B] hover:bg-slate-700 border border-slate-700 px-3.5 py-2 text-xs font-bold text-slate-100 transition"
        >
          <ArrowLeft className="w-4 h-4 text-[#FACC15]" aria-hidden="true" />
          <span>Back to Dashboard</span>
        </button>

        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-lg bg-slate-800 border border-slate-700 px-2.5 py-1 text-[11px] font-semibold text-slate-300">
            {getSourceLabel(notebook.source_type)}
          </span>
          <span className="rounded-lg bg-blue-950/70 border border-blue-500/30 px-2.5 py-1 text-[11px] font-bold text-blue-200">
            {notebook.grade_level} • {notebook.topic}
          </span>
          <span
            className={`rounded-lg border px-2.5 py-1 text-[11px] font-extrabold uppercase tracking-wider ${getDifficultyBadgeStyle(
              notebook.difficulty,
            )}`}
          >
            {notebook.difficulty}
          </span>
        </div>
      </div>

      {/* Signature Ruled Digital Math Notebook Sheet */}
      <div className="rounded-2xl bg-[#131F35] border border-slate-700/90 shadow-2xl overflow-hidden">
        {/* Notebook Header / Problem Prompt ("GIVEN") */}
        <div className="bg-[#1A2942] border-b-2 border-slate-700/90 px-4 sm:px-6 py-4 space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-1">
              <span className="text-[10px] font-extrabold uppercase tracking-widest text-[#FACC15]">
                Problem on Your Notebook • Auto-Saved
              </span>
              <div className="text-base sm:text-xl font-bold text-white leading-relaxed">
                <MathProse text={notebook.problem_prompt} />
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => onSpeak(notebook.problem_prompt)}
                aria-label="Read problem aloud"
                className="rounded-xl bg-[#0F172A] hover:bg-slate-800 border border-slate-700 p-2 text-slate-300 hover:text-[#FACC15] transition"
              >
                <Volume2 className="w-4 h-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => setShowHint((v) => !v)}
                aria-expanded={showHint}
                className={`inline-flex items-center gap-1 rounded-xl border px-3 py-2 text-xs font-bold transition ${
                  showHint
                    ? "bg-[#FACC15] text-[#0F172A] border-[#FACC15]"
                    : "bg-[#0F172A] text-slate-200 border-slate-700 hover:border-[#FACC15]"
                }`}
              >
                <Lightbulb className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Hint</span>
              </button>
            </div>
          </div>

          <p className="text-xs text-slate-300">
            Write one mathematical step per line below and press <strong>Check Step</strong>. Every line is verified live—if a slip sneaks in mid-problem, we catch the exact line so you can fix it right there!
          </p>

          {showHint && (
            <div className="rounded-xl bg-[#0F172A]/90 border border-amber-400/40 px-3.5 py-2.5 text-xs text-amber-100 flex items-start gap-2">
              <Lightbulb className="w-4 h-4 text-[#FACC15] shrink-0 mt-0.5" aria-hidden="true" />
              <MathProse text={notebook.hint} />
            </div>
          )}
        </div>

        {/* Ruled Step-by-Step Lines */}
        <div className="divide-y divide-slate-800/90">
          {notebook.steps.map((step) => {
            const isSlip = step.verdict === "slip";
            const isSolvedLine = step.verdict === "solved";
            const isEditingThis =
              notebook.status === "in_progress" && editingStepNumber === step.step_number;

            return (
              <div
                key={step.id}
                className={`flex items-stretch transition ${
                  isSlip
                    ? "bg-amber-950/25"
                    : isSolvedLine
                      ? "bg-emerald-950/20"
                      : "hover:bg-slate-900/35"
                }`}
              >
                {/* Left Ruled Margin Gutter */}
                <div
                  className={`w-12 sm:w-14 shrink-0 border-r border-rose-400/25 flex flex-col items-center justify-start pt-4 select-none font-mono text-xs font-bold ${
                    isSlip
                      ? "text-amber-300 bg-amber-950/30"
                      : isSolvedLine
                        ? "text-emerald-300"
                        : "text-slate-500"
                  }`}
                >
                  <span>#{String(step.step_number).padStart(2, "0")}</span>
                </div>

                {/* Step Content Body */}
                <div className="flex-1 px-4 sm:px-5 py-3.5 space-y-2.5 min-w-0">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-sm sm:text-base font-semibold text-slate-100 overflow-x-auto">
                      <MathFormula latex={toPreviewLatex(step.raw_input)} />
                    </div>

                    <div className="flex items-center gap-2 flex-wrap">
                      {step.verdict === "valid_step" && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-950/80 border border-emerald-500/40 px-2.5 py-0.5 text-[11px] font-bold text-emerald-300">
                          <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Valid Step</span>
                        </span>
                      )}

                      {isSolvedLine && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#FACC15]/20 border border-[#FACC15]/60 px-2.5 py-0.5 text-[11px] font-extrabold text-[#FACC15]">
                          <Award className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Final Answer Verified</span>
                        </span>
                      )}

                      {isSlip && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/20 border border-amber-400/60 px-2.5 py-0.5 text-[11px] font-extrabold text-amber-200">
                          <ShieldAlert className="w-3.5 h-3.5 text-[#FACC15]" aria-hidden="true" />
                          <span>
                            Mid-Problem Slip
                            {step.misconception_label ? ` • ${step.misconception_label}` : ""}
                          </span>
                        </span>
                      )}

                      {notebook.status === "in_progress" && !isEditingThis && (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingStepNumber(step.step_number);
                            setEditDraft(step.raw_input);
                          }}
                          className="inline-flex items-center gap-1 rounded-lg bg-[#0F172A] hover:bg-slate-800 border border-slate-700 px-2.5 py-1 text-[11px] font-semibold text-slate-300 transition"
                        >
                          <Edit3 className="w-3 h-3" aria-hidden="true" />
                          <span>Edit Line</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Step Feedback / Socratic Nudge */}
                  <div
                    className={`rounded-xl px-3 py-2 text-xs flex items-start justify-between gap-2 ${
                      isSlip
                        ? "bg-amber-950/60 border border-amber-400/50 text-amber-100"
                        : isSolvedLine
                          ? "bg-emerald-950/50 border border-emerald-500/30 text-emerald-200"
                          : "bg-[#0F172A]/60 border border-slate-800 text-slate-300"
                    }`}
                  >
                    <div className="leading-relaxed">
                      <MathProse text={step.feedback} />
                    </div>
                    <button
                      type="button"
                      onClick={() => onSpeak(step.feedback)}
                      aria-label="Read step feedback aloud"
                      className="p-1 text-slate-400 hover:text-[#FACC15] shrink-0"
                    >
                      <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>

                  {/* Slip Action Bar: Ask Riya OR Edit in place */}
                  {isSlip && notebook.status === "in_progress" && (
                    <div className="flex flex-wrap items-center gap-2 pt-0.5">
                      {notebook.linked_session_id && (
                        <button
                          type="button"
                          onClick={() => void openRiyaHelper()}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-[#3B82F6]/20 hover:bg-[#3B82F6]/30 border border-[#3B82F6]/50 px-3 py-1.5 text-xs font-bold text-blue-200 transition"
                        >
                          <MessageSquareHeart className="w-3.5 h-3.5 text-[#FACC15]" aria-hidden="true" />
                          <span>Ask Riya (AI Classmate) Why</span>
                        </button>
                      )}
                      {!isEditingThis && (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingStepNumber(step.step_number);
                            setEditDraft(step.raw_input);
                          }}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-[#FACC15] hover:bg-yellow-300 text-[#0F172A] px-3 py-1.5 text-xs font-extrabold transition"
                        >
                          <Edit3 className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Fix Step #{step.step_number}</span>
                        </button>
                      )}
                      {step.disputed ? (
                        <span className="text-[11px] font-semibold text-amber-200/80">
                          Flagged as &quot;I think this is correct&quot;
                        </span>
                      ) : (
                        <button
                          type="button"
                          disabled={disputingStepId === step.id}
                          onClick={() => void handleDisputeSlip(step.id)}
                          className="text-[11px] font-semibold text-slate-300 hover:text-[#FACC15] underline underline-offset-2 disabled:opacity-50"
                        >
                          {disputingStepId === step.id ? "Flagging..." : "I think this is correct"}
                        </button>
                      )}
                    </div>
                  )}

                  {/* Inline Editor for revising Step #k */}
                  {isEditingThis && (
                    <div className="rounded-xl bg-[#0F172A] border border-[#FACC15]/50 p-3 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#FACC15]">
                          Revising Step #{step.step_number}
                        </span>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              onToggleMic((spoken) =>
                                setEditDraft((prev) => (prev ? `${prev} ${spoken}` : spoken)),
                              )
                            }
                            className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-bold ${
                              isListening
                                ? "bg-rose-500 text-white animate-pulse"
                                : "bg-slate-800 text-[#FACC15] border border-slate-700"
                            }`}
                          >
                            {isListening ? <MicOff className="w-3 h-3" /> : <Mic className="w-3 h-3" />}
                            <span>{isListening ? "Listening..." : "Speak"}</span>
                          </button>
                          {!isSlip && (
                            <button
                              type="button"
                              onClick={() => {
                                setEditingStepNumber(null);
                                setEditDraft("");
                              }}
                              className="text-[11px] font-semibold text-slate-400 hover:text-white"
                            >
                              Cancel
                            </button>
                          )}
                        </div>
                      </div>

                      <MathInputBar
                        id={`edit-step-${step.step_number}`}
                        value={editDraft}
                        onChange={setEditDraft}
                        onSubmit={handleEditStepSubmit}
                        placeholder={`Rewrite Step #${step.step_number} (e.g., combine like terms carefully)`}
                        submitLabel={isCheckingStep ? "Checking..." : `Re-Check Step #${step.step_number}`}
                        isSubmitting={isCheckingStep}
                        accent="gold"
                      />
                    </div>
                  )}
                </div>
              </div>
            );
          })}

          {/* Active Next Blank Line on Notebook (when in_progress and no line is being revised) */}
          {notebook.status === "in_progress" && editingStepNumber === null && (
            <div className="flex items-stretch bg-[#0F172A]/55">
              <div className="w-12 sm:w-14 shrink-0 border-r border-rose-400/25 flex flex-col items-center justify-start pt-5 select-none font-mono text-xs font-extrabold text-[#60A5FA]">
                <span>#{String(nextStepNumber).padStart(2, "0")}</span>
              </div>

              <div className="flex-1 px-4 sm:px-5 py-4 space-y-2.5 min-w-0">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="text-xs font-bold text-sky-300">
                    Step #{nextStepNumber} — Write your next transformation or final simplified answer:
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      onToggleMic((spoken) =>
                        setStepDraft((prev) => (prev ? `${prev} ${spoken}` : spoken)),
                      )
                    }
                    className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-bold transition ${
                      isListening
                        ? "bg-rose-500 text-white animate-pulse"
                        : "bg-[#1E293B] border border-slate-700 text-[#FACC15] hover:border-[#FACC15]"
                    }`}
                  >
                    {isListening ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
                    <span>{isListening ? "Listening..." : "Dictate Step"}</span>
                  </button>
                </div>

                <MathInputBar
                  id="notebook-next-step-input"
                  value={stepDraft}
                  onChange={setStepDraft}
                  onSubmit={handleNewStepSubmit}
                  placeholder={
                    nextStepNumber === 1
                      ? "Write Step #1 (or final simplified answer)..."
                      : `Write Step #${nextStepNumber}...`
                  }
                  submitLabel={isCheckingStep ? "Verifying..." : "Check Step"}
                  isSubmitting={isCheckingStep}
                  accent="blue"
                />
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Inline Checker-Busy Auto-Retry Banner (never loses the student's typed line) */}
      {busyRetryState && (
        <div
          role="status"
          aria-live="polite"
          className="rounded-xl bg-amber-950/75 border border-amber-400/50 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs text-amber-100"
        >
          <span>
            <strong>The checker is busy - retry</strong>
            {!busyRetryState.autoRetried ? " (auto-retrying once in 3s; your step is kept safely in the input)" : " — your step is still in the input."}
          </span>
          <button
            type="button"
            disabled={isCheckingStep}
            onClick={() => void submitStepLine(busyRetryState.stepNumber, busyRetryState.rawInput, true)}
            className="rounded-lg bg-[#FACC15] hover:bg-yellow-300 disabled:opacity-50 text-[#0F172A] font-extrabold px-3 py-1.5 text-xs transition"
          >
            Retry
          </button>
        </div>
      )}

      {/* Optional Inline Riya (Confused Classmate) Helper Drawer */}
      {riyaOpen && (
        <div
          aria-label="Riya AI Classmate step helper"
          className="rounded-2xl bg-[#1E293B] border border-[#3B82F6]/50 p-4 sm:p-5 space-y-3.5 shadow-xl"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <MessageSquareHeart className="w-4 h-4 text-[#FACC15]" aria-hidden="true" />
              <h3 className="text-sm font-extrabold text-white">
                Riya (Confused Classmate) — Let&apos;s figure out this step together!
              </h3>
            </div>
            <button
              type="button"
              aria-label="Close Riya helper"
              onClick={() => setRiyaOpen(false)}
              className="rounded-lg p-1 text-slate-400 hover:text-white"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {isLoadingRiya ? (
            <div className="py-6 flex items-center justify-center gap-2 text-xs text-slate-300">
              <Loader2 className="w-4 h-4 animate-spin text-[#FACC15]" />
              <span>Loading Riya&apos;s notes on your step...</span>
            </div>
          ) : riyaSession ? (
            <>
              <div className="max-h-56 overflow-y-auto space-y-2.5 pr-1">
                {riyaSession.messages.map((msg) => {
                  const isStudent = msg.sender === "student";
                  return (
                    <div
                      key={msg.id}
                      className={`flex ${isStudent ? "justify-end" : "justify-start"}`}
                    >
                      <div
                        className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed ${
                          isStudent
                            ? "bg-[#3B82F6] text-white rounded-br-sm"
                            : "bg-[#0F172A] border border-slate-700 text-slate-100 rounded-bl-sm"
                        }`}
                      >
                        <MathProse text={msg.content} />
                      </div>
                    </div>
                  );
                })}
              </div>

              <form onSubmit={sendRiyaMessage} className="flex gap-2">
                <input
                  type="text"
                  value={riyaChatInput}
                  onChange={(e) => setRiyaChatInput(e.target.value)}
                  placeholder="Explain why that step needs adjusting (or ask Riya a question)..."
                  className="flex-1 rounded-xl bg-[#0F172A] border border-slate-700 px-3.5 py-2.5 text-xs text-white placeholder:text-slate-400"
                />
                <button
                  type="submit"
                  disabled={isSendingRiyaChat || !riyaChatInput.trim()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#3B82F6] hover:bg-blue-500 disabled:opacity-50 px-4 py-2.5 text-xs font-bold text-white transition"
                >
                  {isSendingRiyaChat ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Send className="w-3.5 h-3.5" />
                  )}
                  <span>Reply</span>
                </button>
              </form>
            </>
          ) : null}
        </div>
      )}

      {/* Solved Mastery & 1-Click Adaptive Next Problem Card */}
      {notebook.status === "solved" && (
        <div
          aria-live="polite"
          className="rounded-2xl bg-gradient-to-br from-emerald-950/90 via-[#1E293B] to-[#0F172A] border border-emerald-500/50 p-5 sm:p-6 space-y-4 shadow-2xl"
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1">
              <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/20 border border-emerald-400/40 px-3 py-0.5 text-xs font-extrabold text-emerald-300">
                <Sparkles className="w-3.5 h-3.5 text-[#FACC15]" aria-hidden="true" />
                <span>
                  {notebook.slip_count === 0
                    ? "Zero-Slip Clean Solve!"
                    : `Solved! (${notebook.slip_count} mid-problem slip caught & fixed)`}
                </span>
              </div>
              <h3 className="text-lg sm:text-xl font-extrabold text-white pt-1">
                {adaptationPreview.headline}
              </h3>
              <p className="text-xs sm:text-sm text-slate-300 max-w-2xl">
                {adaptationPreview.subtext}
              </p>
            </div>

            {notebook.recheck_source_session_id && notebook.slip_count === 0 && (
              <span className="rounded-xl bg-[#FACC15]/20 border border-[#FACC15]/60 px-3 py-1.5 text-xs font-extrabold text-[#FACC15]">
                ✓ 3-Day Spaced Recheck Passed!
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="button"
              disabled={isAdaptingNext}
              onClick={() => void handleGenerateAdaptiveNext()}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#FACC15] hover:bg-yellow-300 disabled:opacity-60 text-[#0F172A] font-extrabold text-sm px-5 py-3 shadow-lg transition"
            >
              {isAdaptingNext ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                  <span>Adapting Next Problem...</span>
                </>
              ) : (
                <>
                  <span>
                    {adaptationPreview.mode === "level_up"
                      ? `Next Adaptive Problem (${adaptationPreview.nextDifficulty.toUpperCase()})`
                      : "Practice Targeted Twin Now"}
                  </span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </>
              )}
            </button>

            <button
              type="button"
              onClick={onBackToDashboard}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#0F172A] hover:bg-slate-900 border border-slate-700 px-4 py-3 text-xs sm:text-sm font-bold text-slate-200 transition"
            >
              <span>Return to Mastery Dashboard</span>
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
