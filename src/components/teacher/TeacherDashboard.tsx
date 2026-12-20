"use client";

import Link from "next/link";
import { signOut } from "next-auth/react";
import React, { useCallback, useEffect, useState } from "react";
import {
  Activity,
  Award,
  BookOpen,
  CalendarClock,
  CheckCircle2,
  Clock,
  Filter,
  GraduationCap,
  Lightbulb,
  LogOut,
  RefreshCw,
  TrendingUp,
  X,
} from "lucide-react";
import { MathFormula } from "@/components/MathText";
import type { AuthenticatedUser } from "@/server/auth/auth-service";
import type { ClassroomSummaryDto } from "@/server/services/classroom-service";
import type {
  HeatmapCell,
  HeatmapStudentRow,
  TeacherHeatmapResponse,
} from "@/server/services/heatmap-service";

function getCellColorClasses(intensity: 0 | 1 | 2 | 3): string {
  switch (intensity) {
    case 0:
      return "bg-sky-50 hover:bg-sky-100 border-sky-200 text-sky-900";
    case 1:
      return "bg-yellow-200/90 hover:bg-yellow-300 border-yellow-400 text-slate-950";
    case 2:
      return "bg-orange-200 hover:bg-orange-300 border-orange-400 text-slate-950";
    case 3:
      return "bg-rose-200 hover:bg-rose-300 border-rose-400 text-slate-950";
  }
}

export function TeacherDashboard({
  initialData,
  teacherUser,
  initialClassrooms = [],
}: {
  initialData: TeacherHeatmapResponse;
  teacherUser: AuthenticatedUser;
  initialClassrooms?: ClassroomSummaryDto[];
}) {
  const [data, setData] = useState<TeacherHeatmapResponse>(initialData);
  const [classrooms, setClassrooms] = useState<ClassroomSummaryDto[]>(initialClassrooms);
  const [newClassroomName, setNewClassroomName] = useState<string>("");
  const [isCreatingClassroom, setIsCreatingClassroom] = useState<boolean>(false);
  const [selectedGrade, setSelectedGrade] = useState<string>(initialData.filters.grade);
  const [selectedTopic, setSelectedTopic] = useState<string>(initialData.filters.topic);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [selectedModal, setSelectedModal] = useState<{
    row: HeatmapStudentRow;
    cell: HeatmapCell;
  } | null>(null);

  const fetchHeatmap = useCallback(async (grade: string, topic: string) => {
    setIsLoading(true);
    setErrorMsg(null);
    try {
      const qs = new URLSearchParams({ grade, topic });
      const res = await fetch(`/api/teacher/heatmap?${qs.toString()}`, {
        cache: "no-store",
      });
      if (!res.ok) {
        throw new Error("Could not refresh heatmap analytics.");
      }
      const next = (await res.json()) as TeacherHeatmapResponse;
      setData(next);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to load heatmap.");
    } finally {
      setIsLoading(false);
    }
  }, []);

  const handleGradeChange = (nextGrade: string) => {
    setSelectedGrade(nextGrade);
    void fetchHeatmap(nextGrade, selectedTopic);
  };

  const handleTopicChange = (nextTopic: string) => {
    setSelectedTopic(nextTopic);
    void fetchHeatmap(selectedGrade, nextTopic);
  };

  const handleCreateClassroom = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newClassroomName.trim();
    if (!trimmed || isCreatingClassroom) return;
    setIsCreatingClassroom(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/classrooms", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: trimmed }),
      });
      const payload = (await res.json()) as {
        classroom?: ClassroomSummaryDto;
        error?: { message?: string };
      };
      if (!res.ok || !payload.classroom) {
        throw new Error(payload.error?.message ?? "Could not create classroom.");
      }
      setClassrooms((prev) => [...prev, payload.classroom!]);
      setNewClassroomName("");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to create classroom.");
    } finally {
      setIsCreatingClassroom(false);
    }
  };

  // Live updates via BroadcastChannel + visibility-aware polling
  useEffect(() => {
    let channel: BroadcastChannel | null = null;
    if (typeof window !== "undefined" && typeof BroadcastChannel !== "undefined") {
      channel = new BroadcastChannel("pocket-master-sync");
      channel.onmessage = () => {
        void fetchHeatmap(selectedGrade, selectedTopic);
      };
    }

    const timer = setInterval(() => {
      if (typeof document !== "undefined" && document.visibilityState === "visible") {
        void fetchHeatmap(selectedGrade, selectedTopic);
      }
    }, 30000);

    return () => {
      clearInterval(timer);
      channel?.close();
    };
  }, [fetchHeatmap, selectedGrade, selectedTopic]);

  // Close modal on Escape
  useEffect(() => {
    if (!selectedModal) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setSelectedModal(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [selectedModal]);

  return (
    <div className="teacher-theme min-h-screen bg-[#F8FAFC] text-[#0F172A] pb-16">
      {/* Top Light-Mode Analytics Header */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-slate-900 text-[#FACC15] font-extrabold flex items-center justify-center text-sm shadow-sm">
              PM
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-lg sm:text-xl font-extrabold tracking-tight text-slate-900">
                  Teacher Misconception Heatmap
                </h1>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                  Live
                </span>
              </div>
              <p className="text-xs text-slate-500">
                Real-time Class 6–10 NCERT diagnostic matrix &amp; 5-minute classroom interventions
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 flex-wrap">
            <span className="hidden md:inline-flex items-center rounded-xl bg-slate-100 border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700">
              {teacherUser.name.replace(" (Synthetic Teacher)", "")}
            </span>

            <button
              type="button"
              onClick={() => void fetchHeatmap(selectedGrade, selectedTopic)}
              disabled={isLoading}
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-800 transition"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${isLoading ? "animate-spin" : ""}`}
                aria-hidden="true"
              />
              <span>Refresh</span>
            </button>

            <Link
              href="/student"
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 px-3.5 py-2 text-xs font-bold text-white shadow-sm transition"
            >
              <GraduationCap className="w-4 h-4 text-[#FACC15]" aria-hidden="true" />
              <span>Student Preview</span>
            </Link>

            <button
              type="button"
              onClick={() => void signOut({ callbackUrl: "/login" })}
              className="inline-flex items-center gap-1.5 rounded-xl bg-white hover:bg-rose-50 border border-slate-300 hover:border-rose-300 px-3 py-2 text-xs font-semibold text-slate-700 hover:text-rose-700 transition"
            >
              <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Sign Out</span>
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 pt-6 space-y-6">
        {/* 0. My Classrooms & Student Join Codes */}
        <section
          aria-label="My Classrooms"
          className="rounded-2xl bg-white border border-slate-200 p-4 sm:p-5 shadow-sm space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-extrabold text-slate-900">
                My Classrooms &amp; Student Join Codes
              </h2>
              <p className="text-xs text-slate-500">
                Your heatmap only includes students who joined one of your classrooms.
              </p>
            </div>

            <form onSubmit={(e) => void handleCreateClassroom(e)} className="flex items-center gap-2">
              <label htmlFor="new-classroom-name" className="sr-only">
                New classroom name
              </label>
              <input
                id="new-classroom-name"
                type="text"
                value={newClassroomName}
                onChange={(e) => setNewClassroomName(e.target.value)}
                placeholder="e.g., Class 9A Maths"
                className="rounded-xl bg-slate-50 border border-slate-300 px-3 py-1.5 text-xs text-slate-900 placeholder:text-slate-400"
              />
              <button
                type="submit"
                disabled={isCreatingClassroom || newClassroomName.trim().length < 2}
                className="rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-50 px-3.5 py-1.5 text-xs font-bold text-white transition"
              >
                {isCreatingClassroom ? "Creating..." : "Create Classroom"}
              </button>
            </form>
          </div>

          {classrooms.length > 0 ? (
            <div className="flex flex-wrap gap-2">
              {classrooms.map((c) => (
                <div
                  key={c.id}
                  className="inline-flex items-center gap-2 rounded-xl bg-slate-50 border border-slate-200 px-3 py-1.5 text-xs"
                >
                  <span className="font-bold text-slate-800">{c.name}</span>
                  <code className="rounded bg-slate-900 text-[#FACC15] px-2 py-0.5 font-mono font-extrabold tracking-wider">
                    {c.join_code}
                  </code>
                  <span className="text-slate-500">{c.studentCount} student(s)</span>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2">
              Create your first classroom above and share its join code with students so their progress appears here.
            </p>
          )}
        </section>

        {/* 1. Class & Topic Filter Bar */}
        <section
          aria-label="Class and Topic filters"
          className="rounded-2xl bg-white border border-slate-200 p-4 sm:p-5 shadow-sm flex flex-wrap items-center justify-between gap-4"
        >
          <div className="flex flex-wrap items-center gap-4">
            <div className="flex items-center gap-2 text-sm font-bold text-slate-800">
              <Filter className="w-4 h-4 text-blue-600" aria-hidden="true" />
              <span>Filters</span>
            </div>

            <div className="flex items-center gap-2">
              <label htmlFor="filter-grade" className="text-xs font-semibold text-slate-600">
                Class:
              </label>
              <select
                id="filter-grade"
                value={selectedGrade}
                onChange={(e) => handleGradeChange(e.target.value)}
                className="rounded-xl bg-slate-50 border border-slate-300 px-3 py-2 text-xs sm:text-sm font-semibold text-slate-900"
              >
                {data.filters.availableGrades.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-2">
              <label htmlFor="filter-topic" className="text-xs font-semibold text-slate-600">
                Topic:
              </label>
              <select
                id="filter-topic"
                value={selectedTopic}
                onChange={(e) => handleTopicChange(e.target.value)}
                className="rounded-xl bg-slate-50 border border-slate-300 px-3 py-2 text-xs sm:text-sm font-semibold text-slate-900"
              >
                {data.filters.availableTopics.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>

            {(selectedGrade !== "All Classes" || selectedTopic !== "All Topics") && (
              <button
                type="button"
                onClick={() => {
                  setSelectedGrade("All Classes");
                  setSelectedTopic("All Topics");
                  void fetchHeatmap("All Classes", "All Topics");
                }}
                className="text-xs font-semibold text-blue-700 hover:underline"
              >
                Reset filters
              </button>
            )}
          </div>

          {/* Color Intensity Legend */}
          <div
            aria-label="Error frequency legend"
            className="flex flex-wrap items-center gap-2 text-xs font-medium text-slate-700"
          >
            <span className="text-slate-500 mr-1">Frequency:</span>
            <span className="inline-flex items-center gap-1.5 rounded-lg bg-sky-50 border border-sky-200 px-2.5 py-1">
              <strong>0</strong> Clear
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-lg bg-yellow-200 border border-yellow-400 px-2.5 py-1">
              <strong>1</strong> Slip
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-lg bg-orange-200 border border-orange-400 px-2.5 py-1">
              <strong>2</strong> Repeat
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-lg bg-rose-200 border border-rose-400 px-2.5 py-1">
              <strong>3+</strong> Urgent
            </span>
          </div>
        </section>

        {errorMsg && (
          <div
            role="alert"
            className="rounded-xl bg-rose-50 border border-rose-300 px-4 py-3 text-sm text-rose-800"
          >
            {errorMsg}
          </div>
        )}

        {/* 2. Actionable Insights Panel */}
        <section
          aria-label="Actionable classroom insights"
          className="grid grid-cols-1 lg:grid-cols-3 gap-4"
        >
          {/* Most Common This Week */}
          <div className="rounded-2xl bg-white border border-slate-200 p-5 shadow-sm space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-rose-700">
                <TrendingUp className="w-4 h-4" aria-hidden="true" />
                Most Common This Week
              </span>
              <span className="text-xs font-semibold text-slate-500">
                {selectedGrade} • {selectedTopic}
              </span>
            </div>

            {data.insights.mostCommon ? (
              <>
                <p className="text-xl font-extrabold text-slate-900">
                  {data.insights.mostCommon.summaryText}
                </p>
                <p className="text-xs text-slate-600">
                  Recorded {data.insights.mostCommon.totalOccurrences} total mistake instances across
                  filtered student attempts.
                </p>
              </>
            ) : (
              <p className="text-sm text-slate-500">
                No misconceptions logged yet for this Class / Topic filter.
              </p>
            )}

            <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs text-slate-600">
              <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
                <Award className="w-3.5 h-3.5" aria-hidden="true" />
                Classmate Pass Rate: {data.insights.masteryPassRatePct}%
              </span>
              <span className="inline-flex items-center gap-1 font-semibold text-blue-700">
                <CalendarClock className="w-3.5 h-3.5" aria-hidden="true" />
                {data.insights.scheduledRechecksCount} 3-day rechecks
              </span>
            </div>
          </div>

          {/* Suggested 5-Minute Classroom Activity */}
          <div className="lg:col-span-2 rounded-2xl bg-white border border-blue-200 p-5 shadow-sm space-y-3">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-blue-700">
                <Lightbulb className="w-4 h-4" aria-hidden="true" />
                Suggested 5-Minute Classroom Intervention
              </span>
              {data.insights.suggestedActivity && (
                <span className="rounded-full bg-blue-50 border border-blue-200 px-3 py-0.5 text-xs font-bold text-blue-800">
                  {data.insights.suggestedActivity.title}
                </span>
              )}
            </div>

            {data.insights.suggestedActivity ? (
              <>
                <p className="text-sm text-slate-800 leading-relaxed">
                  {data.insights.suggestedActivity.activity}
                </p>
                <div className="rounded-xl bg-amber-50 border border-amber-200 px-3.5 py-2.5 text-xs text-amber-900 flex items-start gap-2">
                  <Clock className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{data.insights.suggestedActivity.recheckReminder}</span>
                </div>
              </>
            ) : (
              <p className="text-sm text-slate-500">
                Select a class or topic with active student sessions to generate a targeted 5-minute
                classroom warm-up.
              </p>
            )}
          </div>
        </section>

        {/* 3. Dynamic Misconception Heatmap Grid */}
        <section
          aria-labelledby="heatmap-grid-heading"
          className="rounded-2xl bg-white border border-slate-200 shadow-sm overflow-hidden"
        >
          <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 id="heatmap-grid-heading" className="text-base font-extrabold text-slate-900">
                Student × Top 5 Misconceptions Matrix
              </h2>
              <p className="text-xs text-slate-500">
                Click any cell to inspect the student&apos;s exact wrong step and AI classmate mastery
                status.
              </p>
            </div>
            <span className="text-xs text-slate-500">
              Showing {data.rows.length} students • Top {data.columns.length} misconception columns
            </span>
          </div>

          {data.columns.length === 0 || data.rows.length === 0 ? (
            <div className="p-10 text-center space-y-2">
              <BookOpen className="w-8 h-8 text-slate-400 mx-auto" aria-hidden="true" />
              <p className="text-sm font-semibold text-slate-700">
                No misconception records match {selectedGrade} / {selectedTopic}.
              </p>
              <p className="text-xs text-slate-500">
                Try switching back to &quot;All Topics&quot; or complete a session in /student!
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-xs font-bold text-slate-700">
                    <th scope="col" className="py-3.5 px-4 min-w-[180px] sticky left-0 bg-slate-50 z-10">
                      Student
                    </th>
                    {data.columns.map((col) => (
                      <th key={col} scope="col" className="py-3.5 px-3 min-w-[148px] text-center">
                        {col}
                      </th>
                    ))}
                    <th scope="col" className="py-3.5 px-4 text-right min-w-[110px]">
                      Mastery
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {data.rows.map((row) => (
                    <tr key={row.studentId} className="hover:bg-slate-50/80 transition">
                      <th
                        scope="row"
                        className="py-3 px-4 font-semibold text-slate-900 sticky left-0 bg-white z-10 border-r border-slate-100"
                      >
                        <div className="flex items-center gap-2.5">
                          <span className="inline-flex items-center justify-center w-8 h-7 rounded-lg bg-slate-900 text-white text-xs font-extrabold">
                            {row.studentCode}
                          </span>
                          <div>
                            <div className="text-xs sm:text-sm font-bold text-slate-900 leading-tight">
                              {row.studentName.replace(" (Synthetic)", "")}
                            </div>
                            <div className="text-[11px] text-slate-500 font-medium">
                              {row.className}
                            </div>
                          </div>
                        </div>
                      </th>

                      {row.cells.map((cell) => (
                        <td key={cell.label} className="p-2 text-center">
                          <button
                            type="button"
                            onClick={() => setSelectedModal({ row, cell })}
                            aria-label={`${row.studentCode} ${cell.label}: ${cell.count} errors${
                              cell.latestSession?.passedClassmate ? ", passed classmate session" : ""
                            }`}
                            className={`w-full rounded-xl border px-3 py-2.5 flex items-center justify-center gap-1.5 font-extrabold text-xs transition ${getCellColorClasses(
                              cell.intensity,
                            )}`}
                          >
                            <span>{cell.count}</span>
                            {cell.count > 0 && cell.latestSession?.passedClassmate && (
                              <CheckCircle2
                                className="w-3.5 h-3.5 text-emerald-700 shrink-0"
                                aria-label="Passed classmate session"
                              />
                            )}
                            {cell.count > 0 && !cell.latestSession?.passedClassmate && (
                              <Activity
                                className="w-3.5 h-3.5 text-amber-800 shrink-0"
                                aria-label="In progress"
                              />
                            )}
                          </button>
                        </td>
                      ))}

                      <td className="py-3 px-4 text-right text-xs font-semibold text-slate-700">
                        <div className="inline-flex flex-col items-end gap-1">
                          {row.totalErrors === 0 ? (
                            <span className="text-slate-400">No errors</span>
                          ) : (
                            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-emerald-800">
                              {row.completedCount}/{row.totalErrors} proved
                            </span>
                          )}
                          {row.ladderStars > 0 && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 border border-amber-300 px-2 py-0.5 text-[11px] font-bold text-amber-900">
                              ★ {row.ladderStars} ladder pts
                            </span>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </main>

      {/* Cell Drill-Down Modal */}
      {selectedModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="cell-modal-title"
          className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setSelectedModal(null);
          }}
        >
          <div className="bg-white rounded-2xl border border-slate-200 max-w-lg w-full p-5 sm:p-6 shadow-2xl space-y-4 max-h-[88vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-3">
              <div>
                <span className="inline-block rounded-lg bg-slate-900 text-white text-xs font-bold px-2.5 py-0.5 mb-1">
                  {selectedModal.row.studentCode} • {selectedModal.row.className}
                </span>
                <h3 id="cell-modal-title" className="text-lg font-extrabold text-slate-900">
                  {selectedModal.row.studentName.replace(" (Synthetic)", "")} —{" "}
                  {selectedModal.cell.label}
                </h3>
              </div>
              <button
                type="button"
                aria-label="Close details dialog"
                onClick={() => setSelectedModal(null)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>

            {selectedModal.cell.count === 0 || !selectedModal.cell.latestSession ? (
              <div className="rounded-xl bg-sky-50 border border-sky-200 p-4 text-sm text-sky-900">
                Zero recorded slips for <strong>{selectedModal.cell.label}</strong> in the current
                filter view.
              </div>
            ) : (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
                  <span className="rounded-full bg-slate-100 border border-slate-300 px-3 py-1 text-slate-800">
                    Frequency: {selectedModal.cell.count}x
                  </span>
                  {selectedModal.cell.latestSession.passedClassmate ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 border border-emerald-300 px-3 py-1 text-emerald-900">
                      <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                      Passed AI Classmate ({selectedModal.cell.latestSession.status})
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 border border-amber-300 px-3 py-1 text-amber-900">
                      <Activity className="w-3.5 h-3.5" aria-hidden="true" />
                      Still Teaching Classmate
                    </span>
                  )}
                </div>

                <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 space-y-1">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    Problem ({selectedModal.cell.latestSession.gradeLevel} •{" "}
                    {selectedModal.cell.latestSession.topic})
                  </p>
                  <div className="text-sm sm:text-base text-slate-900 overflow-x-auto">
                    <MathFormula latex={selectedModal.cell.latestSession.extractedProblem} />
                  </div>
                </div>

                <div className="rounded-xl bg-rose-50 border border-rose-200 p-3.5 space-y-1">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-rose-700">
                    Student&apos;s Exact Wrong Step
                  </p>
                  <div className="text-sm sm:text-base font-semibold text-rose-950 overflow-x-auto">
                    <MathFormula latex={selectedModal.cell.latestSession.firstWrongStep} />
                  </div>
                </div>

                <p className="text-xs text-slate-600 leading-relaxed">
                  {selectedModal.cell.latestSession.friendlySummary}
                </p>

                {selectedModal.cell.latestSession.recheckDueAt && (
                  <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-xs text-emerald-900 font-medium">
                    3-Day Spaced Recheck Scheduled:{" "}
                    <strong>
                      {new Date(selectedModal.cell.latestSession.recheckDueAt).toLocaleDateString(
                        "en-IN",
                        {
                          weekday: "short",
                          day: "numeric",
                          month: "short",
                          year: "numeric",
                        },
                      )}
                    </strong>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
