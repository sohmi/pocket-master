"use client";

import React from "react";
import { AlertTriangle, RotateCcw } from "lucide-react";

export default function StudentError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="min-h-screen bg-[#0F172A] text-slate-100 flex items-center justify-center p-6">
      <div className="max-w-md w-full rounded-2xl bg-[#1E293B] border border-slate-700 p-6 space-y-4">
        <div className="flex items-center gap-2 text-[#FACC15] font-bold">
          <AlertTriangle className="w-5 h-5" aria-hidden="true" />
          <span>Student Workspace Paused</span>
        </div>
        <p className="text-sm text-slate-300">
          {error.message || "Could not load your companion session right now."}
        </p>
        <button
          type="button"
          onClick={reset}
          className="inline-flex items-center gap-2 rounded-xl bg-[#FACC15] px-4 py-2 text-sm font-bold text-[#0F172A]"
        >
          <RotateCcw className="w-4 h-4" aria-hidden="true" />
          Retry
        </button>
      </div>
    </div>
  );
}
