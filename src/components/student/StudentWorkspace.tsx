"use client";

import Link from "next/link";
import { signOut } from "next-auth/react";
import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  BarChart3,
  BookOpenCheck,
  KeyRound,
  LogOut,
  UserCheck,
  X,
  Zap,
} from "lucide-react";
import { NotebookCanvas } from "@/components/student/NotebookCanvas";
import { StudentDashboardHome } from "@/components/student/StudentDashboardHome";
import { LANGUAGE_LABELS, SPEECH_LOCALE_MAP, UI_STRINGS } from "@/lib/i18n";
import type { SupportedLanguage } from "@/lib/samples";
import type { AuthenticatedUser } from "@/server/auth/auth-service";
import type {
  ClientNotebookDto,
  StudentDashboardDto,
} from "@/server/services/notebook-service";

interface SpeechRecognitionInstance {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

function getBrowserSpeechRecognition(): (new () => SpeechRecognitionInstance) | null {
  if (typeof window === "undefined") return null;
  const win = window as unknown as {
    SpeechRecognition?: new () => SpeechRecognitionInstance;
    webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
  };
  return win.SpeechRecognition ?? win.webkitSpeechRecognition ?? null;
}

function stripLatexForSpeech(raw: string): string {
  return raw
    .replace(/\$\$/g, " ")
    .replace(/\$/g, " ")
    .replace(/\\frac\{([^{}]+)\}\{([^{}]+)\}/g, "$1 over $2")
    .replace(/\\times/g, " times ")
    .replace(/\\div/g, " divided by ")
    .replace(/\\sqrt\{([^{}]+)\}/g, "square root of $1")
    .replace(/\^2/g, " squared ")
    .replace(/\\circ/g, " degrees ")
    .replace(/\\[a-zA-Z]+/g, " ")
    .replace(/[{}]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function notifyLiveHeatmapSync(): void {
  if (typeof window === "undefined" || typeof BroadcastChannel === "undefined") return;
  try {
    const ch = new BroadcastChannel("pocket-master-sync");
    ch.postMessage({ type: "session_updated", ts: Date.now() });
    ch.close();
  } catch {
    // Ignore unsupported environments
  }
}

export interface StudentWorkspaceInitialProps {
  currentUser: AuthenticatedUser;
  initialDashboard: StudentDashboardDto;
  initialNotebook: ClientNotebookDto | null;
  geminiConfigured: boolean;
}

export function StudentWorkspace({
  currentUser,
  initialDashboard,
  initialNotebook,
  geminiConfigured,
}: StudentWorkspaceInitialProps) {
  const [language, setLanguage] = useState<SupportedLanguage>(
    currentUser.preferred_language || "en",
  );
  const [studentClass, setStudentClass] = useState<string>(currentUser.class_name);
  const [dashboard, setDashboard] = useState<StudentDashboardDto>(initialDashboard);
  const [activeNotebook, setActiveNotebook] = useState<ClientNotebookDto | null>(initialNotebook);

  const [toast, setToast] = useState<{ kind: "error" | "info"; text: string } | null>(null);
  const [isListening, setIsListening] = useState<boolean>(false);
  const [joinCodeInput, setJoinCodeInput] = useState<string>("");
  const [isJoiningClass, setIsJoiningClass] = useState<boolean>(false);

  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const strings = UI_STRINGS[language];

  const refreshDashboard = useCallback(async () => {
    try {
      const res = await fetch("/api/dashboard", { cache: "no-store" });
      if (!res.ok) return;
      const payload = (await res.json()) as { dashboard?: StudentDashboardDto };
      if (payload.dashboard) {
        setDashboard(payload.dashboard);
      }
    } catch {
      // Keep cached dashboard on transient error
    }
  }, []);

  // Keep browser Back/Forward buttons synced with ?notebook=<id>
  useEffect(() => {
    const onPopState = () => {
      const params = new URLSearchParams(window.location.search);
      const nbId = params.get("notebook");
      if (!nbId) {
        setActiveNotebook(null);
        void refreshDashboard();
        return;
      }
      void (async () => {
        try {
          const res = await fetch(`/api/notebooks/${encodeURIComponent(nbId)}`, {
            cache: "no-store",
          });
          if (!res.ok) {
            setActiveNotebook(null);
            return;
          }
          const payload = (await res.json()) as { notebook?: ClientNotebookDto };
          if (payload.notebook) {
            setActiveNotebook(payload.notebook);
          }
        } catch {
          setActiveNotebook(null);
        }
      })();
    };

    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, [refreshDashboard]);

  const openNotebook = useCallback((nb: ClientNotebookDto) => {
    setActiveNotebook(nb);
    setToast(null);
    if (typeof window !== "undefined") {
      const targetUrl = `/student?notebook=${encodeURIComponent(nb.id)}`;
      if (window.location.pathname + window.location.search !== targetUrl) {
        window.history.pushState({ notebookId: nb.id }, "", targetUrl);
      }
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  }, []);

  const handleNotebookUpdated = useCallback(
    (nb: ClientNotebookDto) => {
      setActiveNotebook(nb);
      if (typeof window !== "undefined") {
        const targetUrl = `/student?notebook=${encodeURIComponent(nb.id)}`;
        if (window.location.pathname + window.location.search !== targetUrl) {
          window.history.pushState({ notebookId: nb.id }, "", targetUrl);
        }
      }
      void refreshDashboard();
    },
    [refreshDashboard],
  );

  const backToDashboard = useCallback(() => {
    setActiveNotebook(null);
    setToast(null);
    if (typeof window !== "undefined") {
      window.history.pushState({}, "", "/student");
    }
    void refreshDashboard();
  }, [refreshDashboard]);

  const persistProfilePreference = async (nextClass: string, nextLang: SupportedLanguage) => {
    if (currentUser.role !== "student") return;
    try {
      await fetch("/api/auth/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          class_name: nextClass,
          preferred_language: nextLang,
        }),
      });
      await refreshDashboard();
    } catch {
      // Non-blocking preference save
    }
  };

  const handleLanguageChange = (nextLang: SupportedLanguage) => {
    setLanguage(nextLang);
    void persistProfilePreference(studentClass, nextLang);
  };

  const handleClassChange = (nextClass: string) => {
    setStudentClass(nextClass);
    void persistProfilePreference(nextClass, language);
  };

  const handleJoinClassroom = async (e: React.FormEvent) => {
    e.preventDefault();
    const code = joinCodeInput.trim();
    if (!code || isJoiningClass) return;
    setIsJoiningClass(true);
    setToast(null);
    try {
      const res = await fetch("/api/classrooms/join", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ joinCode: code }),
      });
      const payload = (await res.json()) as {
        classroom?: { name: string; join_code: string };
        error?: { message?: string };
      };
      if (!res.ok || !payload.classroom) {
        throw new Error(payload.error?.message ?? "Could not join classroom.");
      }
      setJoinCodeInput("");
      setToast({
        kind: "info",
        text: `Joined classroom "${payload.classroom.name}" (${payload.classroom.join_code}).`,
      });
    } catch (err) {
      setToast({
        kind: "error",
        text: err instanceof Error ? err.message : "Failed to join classroom.",
      });
    } finally {
      setIsJoiningClass(false);
    }
  };

  const speakText = useCallback(
    (text: string) => {
      if (typeof window === "undefined" || !("speechSynthesis" in window)) {
        setToast({
          kind: "info",
          text: "Read-aloud (Text-to-Speech) is not available in this browser.",
        });
        return;
      }
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(stripLatexForSpeech(text));
      utterance.lang = SPEECH_LOCALE_MAP[language];
      utterance.rate = 0.96;
      window.speechSynthesis.speak(utterance);
    },
    [language],
  );

  const toggleVoiceInput = useCallback(
    (onTranscript: (spoken: string) => void) => {
      const SpeechCtor = getBrowserSpeechRecognition();
      if (!SpeechCtor) {
        setToast({
          kind: "info",
          text: "Voice input (Web Speech API) requires Chrome, Edge, or Android WebView.",
        });
        return;
      }

      if (isListening && recognitionRef.current) {
        recognitionRef.current.stop();
        setIsListening(false);
        return;
      }

      const rec = new SpeechCtor();
      rec.lang = SPEECH_LOCALE_MAP[language];
      rec.interimResults = false;
      rec.maxAlternatives = 1;
      rec.onresult = (event) => {
        const transcript = event.results[0]?.[0]?.transcript ?? "";
        if (transcript) {
          onTranscript(transcript);
        }
      };
      rec.onerror = () => {
        setIsListening(false);
        setToast({
          kind: "info",
          text: "Microphone permission was declined or no speech was heard. You can keep typing!",
        });
      };
      rec.onend = () => {
        setIsListening(false);
      };
      recognitionRef.current = rec;
      setIsListening(true);
      rec.start();
    },
    [isListening, language],
  );

  return (
    <div className="min-h-screen bg-[#0F172A] text-slate-50 pb-16">
      {/* Top Sticky Mobile-First Navigation Bar */}
      <header className="sticky top-0 z-30 bg-[#0F172A]/95 backdrop-blur border-b border-slate-800">
        <div className="max-w-3xl mx-auto px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={backToDashboard}
            className="flex items-center gap-2.5 text-left group"
          >
            <div className="w-9 h-9 rounded-xl bg-[#1E293B] border border-[#3B82F6]/50 group-hover:border-[#FACC15] flex items-center justify-center text-[#FACC15] font-extrabold text-sm transition">
              PM
            </div>
            <div>
              <h1 className="text-base sm:text-lg font-extrabold tracking-tight text-white leading-tight">
                {strings.appTitle}
              </h1>
              <p className="text-[11px] text-slate-400 hidden sm:block">
                Step-by-Step Math Notebook &amp; Mastery Radar
              </p>
            </div>
          </button>

          <div className="flex items-center gap-2 flex-wrap">
            {/* Language Switcher */}
            <div
              role="group"
              aria-label="Language selector"
              className="inline-flex rounded-xl bg-[#1E293B] p-1 border border-slate-700/80"
            >
              {(["en", "hi", "mr"] as const).map((langKey) => {
                const active = language === langKey;
                return (
                  <button
                    key={langKey}
                    type="button"
                    aria-pressed={active}
                    onClick={() => handleLanguageChange(langKey)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition ${
                      active
                        ? "bg-[#FACC15] text-[#0F172A]"
                        : "text-slate-300 hover:text-white"
                    }`}
                  >
                    {LANGUAGE_LABELS[langKey]}
                  </button>
                );
              })}
            </div>

            {currentUser.role === "teacher" && (
              <Link
                href="/teacher"
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#1E293B] hover:bg-slate-700 border border-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-200 transition"
              >
                <BarChart3 className="w-3.5 h-3.5 text-[#FACC15]" aria-hidden="true" />
                <span>{strings.teacherDashboardLink}</span>
              </Link>
            )}

            <button
              type="button"
              onClick={() => void signOut({ callbackUrl: "/login" })}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#1E293B] hover:bg-rose-950/60 border border-slate-700 hover:border-rose-500/40 px-3 py-1.5 text-xs font-semibold text-slate-200 transition"
            >
              <LogOut className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
              <span>Sign Out</span>
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-4 pt-5 space-y-5">
        {/* Authenticated Profile & Live Gemini Status Bar */}
        <section
          aria-label="Authenticated learner profile"
          className="rounded-2xl bg-[#1E293B]/80 border border-slate-800 px-4 py-3 flex flex-wrap items-center justify-between gap-3"
        >
          <div className="flex items-center gap-2.5 text-xs">
            <span className="inline-flex items-center justify-center rounded-lg bg-[#3B82F6] text-white font-extrabold px-2 py-1">
              {currentUser.code}
            </span>
            <div>
              <div className="font-bold text-slate-100 flex items-center gap-1.5">
                <UserCheck className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
                <span>{currentUser.name.replace(" (Synthetic)", "")}</span>
              </div>
              <div className="text-[11px] text-slate-400">
                {currentUser.email ?? "Signed in"} •{" "}
                {currentUser.role === "teacher" ? "Teacher Preview" : studentClass}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2.5 flex-wrap">
            {geminiConfigured ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-950/70 border border-emerald-500/40 px-2.5 py-1 text-[11px] font-bold text-emerald-300">
                <Zap className="w-3 h-3 text-[#FACC15]" aria-hidden="true" />
                <span>Live Gemini AI</span>
              </span>
            ) : null}

            {activeNotebook && (
              <span className="inline-flex items-center gap-1 rounded-full bg-sky-950/70 border border-sky-500/30 px-2.5 py-1 text-[11px] font-bold text-sky-200">
                <BookOpenCheck className="w-3 h-3 text-[#FACC15]" aria-hidden="true" />
                <span>Notebook Auto-Saved</span>
              </span>
            )}

            {currentUser.role === "student" && (
              <div className="flex items-center gap-2 flex-wrap">
                <div className="flex items-center gap-1.5">
                  <label htmlFor="profile-class-select" className="text-[11px] text-slate-400 font-semibold">
                    Class:
                  </label>
                  <select
                    id="profile-class-select"
                    value={studentClass}
                    onChange={(e) => handleClassChange(e.target.value)}
                    className="rounded-lg bg-[#0F172A] border border-slate-700 px-2.5 py-1 text-xs font-semibold text-slate-100"
                  >
                    {["Class 6", "Class 7", "Class 8", "Class 9", "Class 10"].map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                <form onSubmit={(e) => void handleJoinClassroom(e)} className="flex items-center gap-1">
                  <label htmlFor="profile-join-code" className="sr-only">
                    Classroom join code
                  </label>
                  <input
                    id="profile-join-code"
                    type="text"
                    maxLength={16}
                    value={joinCodeInput}
                    onChange={(e) => setJoinCodeInput(e.target.value.toUpperCase())}
                    placeholder="Class code"
                    className="w-24 rounded-lg bg-[#0F172A] border border-slate-700 px-2 py-1 text-xs uppercase text-slate-100 placeholder:normal-case placeholder:text-slate-500"
                  />
                  <button
                    type="submit"
                    disabled={isJoiningClass || joinCodeInput.trim().length < 4}
                    className="rounded-lg bg-[#3B82F6] hover:bg-blue-500 disabled:opacity-50 px-2.5 py-1 text-xs font-bold text-white transition"
                  >
                    Join
                  </button>
                </form>
              </div>
            )}
          </div>
        </section>

        {/* Missing Key Warning if unconfigured */}
        {!geminiConfigured && (
          <div
            role="status"
            className="rounded-xl bg-amber-950/60 border border-amber-400/50 px-4 py-3 flex items-start gap-2.5 text-xs text-amber-100"
          >
            <KeyRound className="w-4 h-4 text-[#FACC15] shrink-0 mt-0.5" aria-hidden="true" />
            <span>
              <strong>Add your Gemini API Key to activate live AI:</strong> paste{" "}
              <code className="bg-[#0F172A] px-1.5 py-0.5 rounded text-[#FACC15]">
                GEMINI_API_KEY=&quot;...&quot;
              </code>{" "}
              in <code className="bg-[#0F172A] px-1.5 py-0.5 rounded">C:\Users\soham\pocket-master-mvp\.env</code>{" "}
              and restart the server.
            </span>
          </div>
        )}

        {/* Error / Status Toast */}
        {toast && (
          <div
            role="alert"
            className={`rounded-xl px-4 py-3 flex items-center justify-between gap-3 text-xs font-medium border ${
              toast.kind === "error"
                ? "bg-rose-950/80 border-rose-500/50 text-rose-100"
                : "bg-slate-800 border-slate-600 text-slate-100"
            }`}
          >
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 text-[#FACC15]" aria-hidden="true" />
              <span>{toast.text}</span>
            </div>
            <button
              type="button"
              aria-label="Close alert"
              onClick={() => setToast(null)}
              className="p-1 hover:opacity-80"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        )}

        {/* Cohesive 2-State Product Flow: Persistent Dashboard <-> Interactive Step-by-Step Math Notebook */}
        {activeNotebook ? (
          <NotebookCanvas
            notebook={activeNotebook}
            language={language}
            isListening={isListening}
            onToggleMic={toggleVoiceInput}
            onSpeak={speakText}
            onBackToDashboard={backToDashboard}
            onNotebookUpdated={handleNotebookUpdated}
            onNotifyHeatmap={notifyLiveHeatmapSync}
            onErrorToast={(msg) => setToast({ kind: "error", text: msg })}
          />
        ) : (
          <StudentDashboardHome
            dashboard={dashboard}
            studentClass={studentClass}
            language={language}
            isListening={isListening}
            onToggleMic={toggleVoiceInput}
            onOpenNotebook={openNotebook}
            onErrorToast={(msg) => setToast({ kind: "error", text: msg })}
          />
        )}
      </main>
    </div>
  );
}
