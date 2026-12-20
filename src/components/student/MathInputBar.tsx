"use client";

import React, { useRef } from "react";
import { CheckCircle2, Loader2 } from "lucide-react";
import { MathFormula } from "@/components/MathText";

const KEYPAD_CHIPS = [
  { label: "=", insert: " = " },
  { label: "x²", insert: "^2" },
  { label: "÷ /", insert: "/" },
  { label: "√()", insert: "sqrt()" },
  { label: "+", insert: " + " },
  { label: "−", insert: " - " },
  { label: "( )", insert: "()" },
  { label: ",", insert: ", " },
] as const;

export function toPreviewLatex(raw: string): string {
  return raw
    .trim()
    .replace(/sqrt\(([^)]*)\)/gi, "\\sqrt{$1}")
    .replace(/(\d+|[a-zA-Z])\s*\/\s*(\d+|[a-zA-Z])/g, "\\frac{$1}{$2}")
    .replace(/\*/g, " \\times ");
}

export interface MathInputBarProps {
  id: string;
  value: string;
  onChange: (next: string) => void;
  onSubmit: (e: React.FormEvent) => void;
  placeholder: string;
  submitLabel: string;
  isSubmitting: boolean;
  accent?: "blue" | "gold";
}

export function MathInputBar({
  id,
  value,
  onChange,
  onSubmit,
  placeholder,
  submitLabel,
  isSubmitting,
  accent = "blue",
}: MathInputBarProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);

  const insertToken = (token: string) => {
    const el = inputRef.current;
    if (!el) {
      onChange(value + token);
      return;
    }
    const start = el.selectionStart ?? value.length;
    const end = el.selectionEnd ?? value.length;
    const next = value.slice(0, start) + token + value.slice(end);
    onChange(next);
    const cursorPos = token.endsWith("()") ? start + token.length - 1 : start + token.length;
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(cursorPos, cursorPos);
    });
  };

  const showPreview = value.trim().length > 0 && /[0-9a-zA-Z]/.test(value);

  return (
    <form onSubmit={onSubmit} className="space-y-2.5">
      {/* Quick Math Keypad Chips */}
      <div className="flex flex-wrap items-center gap-1.5" aria-label="Math symbol quick keys">
        <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mr-1">
          Math Keys:
        </span>
        {KEYPAD_CHIPS.map((chip) => (
          <button
            key={chip.label}
            type="button"
            onClick={() => insertToken(chip.insert)}
            className="rounded-lg bg-[#1E293B] hover:bg-slate-700 border border-slate-600 px-2.5 py-1 text-xs font-bold text-slate-200 transition"
          >
            {chip.label}
          </button>
        ))}
      </div>

      <div className="flex flex-col sm:flex-row gap-2.5">
        <label htmlFor={id} className="sr-only">
          {placeholder}
        </label>
        <input
          ref={inputRef}
          id={id}
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          style={{ fontFamily: "var(--font-mono), var(--font-deva), monospace" }}
          className="flex-1 rounded-xl bg-[#1E293B] border border-slate-600 px-4 py-3 text-sm text-white placeholder:text-slate-400"
        />
        <button
          type="submit"
          disabled={isSubmitting || !value.trim()}
          className={`inline-flex items-center justify-center gap-2 rounded-xl disabled:opacity-50 px-5 py-3 text-sm font-extrabold transition ${
            accent === "gold"
              ? "bg-[#FACC15] hover:bg-yellow-300 text-[#0F172A]"
              : "bg-[#3B82F6] hover:bg-blue-500 text-white"
          }`}
        >
          {isSubmitting ? (
            <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
          ) : (
            <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
          )}
          <span>{submitLabel}</span>
        </button>
      </div>

      {/* Live KaTeX Input Preview */}
      {showPreview && (
        <div className="rounded-lg bg-slate-900/90 border border-slate-700/80 px-3 py-1.5 flex items-center gap-2 text-xs text-slate-300 overflow-x-auto">
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 shrink-0">
            Live Math:
          </span>
          <MathFormula latex={toPreviewLatex(value)} className="text-sky-200 text-sm" />
        </div>
      )}
    </form>
  );
}
