"use client";

import React from "react";
import { AlertTriangle, RotateCcw } from "lucide-react";

export default function TeacherError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="min-h-screen bg-[#F8FAFC] text-slate-900 flex items-center justify-center p-6">
      <div className="max-w-md w-full rounded-2xl bg-white border border-slate-200 p-6 space-y-4 shadow-md">
        <div className="flex items-center gap-2 text-rose-700 font-bold">
          <AlertTriangle className="w-5 h-5" aria-hidden="true" />
          <span>Analytics View Interrupted</span>
        </div>
        <p className="text-sm text-slate-600">
          {error.message || "Could not load the classroom heatmap right now."}
        </p>
        <button
          type="button"
          onClick={reset}
          className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2 text-sm font-bold text-white"
        >
          <RotateCcw className="w-4 h-4" aria-hidden="true" />
          Reload Heatmap
        </button>
      </div>
    </div>
  );
}
