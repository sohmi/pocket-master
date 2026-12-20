"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { signIn } from "next-auth/react";
import React, { useState } from "react";
import {
  AlertCircle,
  GraduationCap,
  KeyRound,
  Loader2,
  ShieldCheck,
  Sparkles,
  UserPlus,
} from "lucide-react";

const STUDENT_CLASSES = ["Class 6", "Class 7", "Class 8", "Class 9", "Class 10"] as const;

export function RegisterForm({ googleEnabled }: { googleEnabled: boolean }) {
  const router = useRouter();
  const [role, setRole] = useState<"student" | "teacher">("student");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [className, setClassName] = useState<string>("Class 8");
  const [language, setLanguage] = useState<"en" | "hi" | "mr">("en");
  const [teacherInviteCode, setTeacherInviteCode] = useState("");
  const [classroomJoinCode, setClassroomJoinCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          email: email.trim(),
          password,
          role,
          class_name: role === "teacher" ? "All Classes" : className,
          preferred_language: language,
          ...(role === "teacher"
            ? { teacherInviteCode: teacherInviteCode.trim() }
            : classroomJoinCode.trim()
              ? { classroomJoinCode: classroomJoinCode.trim() }
              : {}),
        }),
      });

      const payload = (await res.json()) as {
        user?: { email: string; role: "student" | "teacher" };
        error?: { message?: string };
      };

      if (!res.ok || !payload.user) {
        throw new Error(payload.error?.message ?? "Registration failed. Please check your entries.");
      }

      // Auto sign-in via Auth.js credentials after account creation
      const signInRes = await signIn("credentials", {
        identifier: email.trim(),
        password,
        redirect: false,
      });

      if (signInRes?.error) {
        router.push("/login");
        return;
      }

      router.push(role === "teacher" ? "/teacher" : "/student");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to create account.");
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#0F172A] text-slate-50 flex flex-col justify-center items-center px-4 py-10">
      <div className="w-full max-w-md space-y-6">
        <div className="text-center space-y-2">
          <Link
            href="/"
            className="inline-flex items-center gap-2 rounded-full bg-[#1E293B] border border-slate-700 px-3.5 py-1.5 text-xs font-bold text-[#FACC15]"
          >
            <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Pocket Master • Create Account</span>
          </Link>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white">
            Start Mastering Maths
          </h1>
          <p className="text-sm text-slate-400">
            Track your Easy → Hard practice ladders and 3-day spaced rechecks.
          </p>
        </div>

        <div className="rounded-2xl bg-[#1E293B] border border-slate-700/80 p-6 shadow-2xl space-y-5">
          {/* Role Switcher */}
          <div
            role="group"
            aria-label="Account role"
            className="grid grid-cols-2 rounded-xl bg-[#0F172A] p-1 border border-slate-700"
          >
            <button
              type="button"
              aria-pressed={role === "student"}
              onClick={() => {
                setRole("student");
                setError(null);
              }}
              className={`py-2 px-3 rounded-lg text-xs font-bold inline-flex items-center justify-center gap-1.5 transition ${
                role === "student"
                  ? "bg-[#3B82F6] text-white"
                  : "text-slate-400 hover:text-white"
              }`}
            >
              <GraduationCap className="w-4 h-4" aria-hidden="true" />
              <span>Student (Class 6–10)</span>
            </button>
            <button
              type="button"
              aria-pressed={role === "teacher"}
              onClick={() => {
                setRole("teacher");
                setError(null);
              }}
              className={`py-2 px-3 rounded-lg text-xs font-bold inline-flex items-center justify-center gap-1.5 transition ${
                role === "teacher"
                  ? "bg-[#FACC15] text-[#0F172A]"
                  : "text-slate-400 hover:text-white"
              }`}
            >
              <KeyRound className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Teacher (Invite)</span>
            </button>
          </div>

          {role === "student" && googleEnabled && (
            <button
              type="button"
              onClick={() => void signIn("google", { callbackUrl: "/student" })}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-white hover:bg-slate-100 text-slate-900 font-bold text-sm px-4 py-2.5 transition"
            >
              <span>Sign up fast with Google</span>
            </button>
          )}

          {error && (
            <div
              role="alert"
              className="rounded-xl bg-rose-950/80 border border-rose-500/50 px-3.5 py-2.5 text-xs text-rose-100 flex items-start gap-2"
            >
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-300 mt-0.5" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="reg-name" className="block text-xs font-semibold text-slate-300">
                Full Name
              </label>
              <input
                id="reg-name"
                type="text"
                required
                minLength={2}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={role === "student" ? "e.g., Aarav Sharma" : "e.g., Mrs. Deshmukh"}
                className="w-full rounded-xl bg-[#0F172A] border border-slate-700 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="reg-email" className="block text-xs font-semibold text-slate-300">
                Email Address
              </label>
              <input
                id="reg-email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@school.edu"
                className="w-full rounded-xl bg-[#0F172A] border border-slate-700 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="reg-password" className="block text-xs font-semibold text-slate-300">
                Password (minimum 8 characters)
              </label>
              <input
                id="reg-password"
                type="password"
                required
                minLength={8}
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Create a strong password"
                className="w-full rounded-xl bg-[#0F172A] border border-slate-700 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500"
              />
            </div>

            {role === "student" ? (
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <label htmlFor="reg-class" className="block text-xs font-semibold text-slate-300">
                      Class
                    </label>
                    <select
                      id="reg-class"
                      value={className}
                      onChange={(e) => setClassName(e.target.value)}
                      className="w-full rounded-xl bg-[#0F172A] border border-slate-700 px-3 py-2.5 text-sm text-white"
                    >
                      {STUDENT_CLASSES.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor="reg-lang" className="block text-xs font-semibold text-slate-300">
                      Language
                    </label>
                    <select
                      id="reg-lang"
                      value={language}
                      onChange={(e) => setLanguage(e.target.value as "en" | "hi" | "mr")}
                      className="w-full rounded-xl bg-[#0F172A] border border-slate-700 px-3 py-2.5 text-sm text-white"
                    >
                      <option value="en">English</option>
                      <option value="hi">हिंदी (Hindi)</option>
                      <option value="mr">मराठी (Marathi)</option>
                    </select>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="reg-join-code" className="block text-xs font-semibold text-slate-300">
                    Classroom Join Code (Optional)
                  </label>
                  <input
                    id="reg-join-code"
                    type="text"
                    maxLength={16}
                    value={classroomJoinCode}
                    onChange={(e) => setClassroomJoinCode(e.target.value.toUpperCase())}
                    placeholder="Ask your teacher (or join later)"
                    className="w-full rounded-xl bg-[#0F172A] border border-slate-700 px-3.5 py-2.5 text-sm uppercase tracking-wider text-white placeholder:normal-case placeholder:tracking-normal placeholder:text-slate-500"
                  />
                </div>
              </div>
            ) : (
              <div className="space-y-1.5">
                <label
                  htmlFor="reg-invite-code"
                  className="block text-xs font-semibold text-amber-300"
                >
                  Teacher Invite Code (Required)
                </label>
                <input
                  id="reg-invite-code"
                  type="password"
                  required
                  value={teacherInviteCode}
                  onChange={(e) => setTeacherInviteCode(e.target.value)}
                  placeholder="Enter school admin teacher code"
                  className="w-full rounded-xl bg-[#0F172A] border border-amber-400/50 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500"
                />
                <p className="text-[11px] text-slate-400">
                  Protects student classroom heatmaps from unauthorized sign-ups.
                </p>
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#FACC15] hover:bg-yellow-300 disabled:opacity-60 px-4 py-3 text-sm font-extrabold text-[#0F172A] transition shadow-md"
            >
              {loading ? (
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
              ) : (
                <UserPlus className="w-4 h-4" aria-hidden="true" />
              )}
              <span>
                {role === "student" ? "Create Student Account" : "Create Teacher Account"}
              </span>
            </button>
          </form>
        </div>

        <p className="text-center text-xs text-slate-400">
          Already have an account?{" "}
          <Link href="/login" className="text-[#FACC15] font-bold hover:underline">
            Sign in
          </Link>
        </p>

        <div className="flex items-center justify-center gap-1.5 text-[11px] text-slate-500">
          <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
          <span>Passwords hashed with Node scrypt • Protected RBAC</span>
        </div>
      </div>
    </div>
  );
}
