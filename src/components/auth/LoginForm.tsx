"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { signIn } from "next-auth/react";
import React, { useState } from "react";
import { AlertCircle, ArrowRight, KeyRound, Loader2, LogIn, ShieldCheck, Sparkles } from "lucide-react";

export function LoginForm({
  googleEnabled,
  callbackUrl,
  showDemoHelpers,
}: {
  googleEnabled: boolean;
  callbackUrl: string;
  showDemoHelpers: boolean;
}) {
  const router = useRouter();
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleCredentialsSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!identifier.trim() || !password) return;
    setLoading(true);
    setError(null);

    try {
      const res = await signIn("credentials", {
        identifier: identifier.trim(),
        password,
        redirect: false,
      });

      if (!res || res.error) {
        setError("Invalid roll code/email or password. Check your details and try again.");
        setLoading(false);
        return;
      }

      // Smart default route: teachers go to /teacher unless callbackUrl explicitly targets /student
      const isTeacherLogin =
        identifier.trim().toUpperCase() === "T1" ||
        identifier.trim().toLowerCase().includes("teacher");
      const target =
        callbackUrl && callbackUrl !== "/"
          ? callbackUrl
          : isTeacherLogin
            ? "/teacher"
            : "/student";

      router.push(target);
      router.refresh();
    } catch {
      setError("Could not reach the sign-in service. Please try again.");
      setLoading(false);
    }
  };

  const handleGoogleLogin = async () => {
    if (!googleEnabled) {
      setError(
        "Google OAuth isn't configured yet—set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in .env to activate live Google Sign-In, or sign in with your Student Code / Email below.",
      );
      return;
    }
    setLoading(true);
    await signIn("google", { callbackUrl: callbackUrl || "/student" });
  };

  const fillDemo = (id: string, pwd: string) => {
    setIdentifier(id);
    setPassword(pwd);
    setError(null);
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
            <span>Pocket Master • Class 6–10 Maths</span>
          </Link>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white">
            Welcome back
          </h1>
          <p className="text-sm text-slate-400">
            Sign in with your Student Roll Code, Email, or Google account.
          </p>
        </div>

        <div className="rounded-2xl bg-[#1E293B] border border-slate-700/80 p-6 shadow-2xl space-y-5">
          {/* Google OAuth Button */}
          <button
            type="button"
            onClick={() => void handleGoogleLogin()}
            disabled={loading}
            className="w-full inline-flex items-center justify-center gap-2.5 rounded-xl bg-white hover:bg-slate-100 text-slate-900 font-bold text-sm px-4 py-3 transition shadow-sm disabled:opacity-60"
          >
            <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="#4285F4"
                d="M23.745 12.27c0-.79-.07-1.54-.19-2.27h-11.3v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
              />
              <path
                fill="#34A853"
                d="M12.255 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96h-3.98v3.09C3.515 21.3 7.565 24 12.255 24z"
              />
              <path
                fill="#FBBC05"
                d="M5.525 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62h-3.98a11.86 11.86 0 0 0 0 10.76l3.98-3.09z"
              />
              <path
                fill="#EA4335"
                d="M12.255 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C18.205 1.19 15.495 0 12.255 0c-4.69 0-8.74 2.7-10.71 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
              />
            </svg>
            <span>Continue with Google</span>
            {!googleEnabled && (
              <span className="text-[10px] font-semibold bg-slate-200 text-slate-600 px-1.5 py-0.5 rounded">
                Setup .env
              </span>
            )}
          </button>

          <div className="relative flex items-center justify-center">
            <div className="border-t border-slate-700 w-full" />
            <span className="bg-[#1E293B] px-3 text-xs text-slate-400 font-medium shrink-0">
              or sign in with credentials
            </span>
            <div className="border-t border-slate-700 w-full" />
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-xl bg-rose-950/80 border border-rose-500/50 px-3.5 py-2.5 text-xs text-rose-100 flex items-start gap-2"
            >
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-300 mt-0.5" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={(e) => void handleCredentialsSubmit(e)} className="space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="login-identifier" className="block text-xs font-semibold text-slate-300">
                Email or Student Roll Code (e.g., S7 or s7@pocketmaster.edu)
              </label>
              <input
                id="login-identifier"
                type="text"
                required
                autoComplete="username"
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                placeholder="S7 or you@school.edu"
                className="w-full rounded-xl bg-[#0F172A] border border-slate-700 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="login-password" className="block text-xs font-semibold text-slate-300">
                Password
              </label>
              <input
                id="login-password"
                type="password"
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                className="w-full rounded-xl bg-[#0F172A] border border-slate-700 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#FACC15] hover:bg-yellow-300 disabled:opacity-60 px-4 py-3 text-sm font-extrabold text-[#0F172A] transition shadow-md"
            >
              {loading ? (
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
              ) : (
                <LogIn className="w-4 h-4" aria-hidden="true" />
              )}
              <span>Sign In</span>
            </button>
          </form>

          {showDemoHelpers && (
            <div className="pt-3 border-t border-slate-700/80 space-y-2">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                <KeyRound className="w-3.5 h-3.5 text-[#FACC15]" aria-hidden="true" />
                Quick-Fill Seeded Demo Accounts
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => fillDemo("S7", "Student@123")}
                  className="rounded-lg bg-[#0F172A] hover:bg-slate-900 border border-slate-700 px-2.5 py-2 text-[11px] font-semibold text-slate-200 text-left"
                >
                  <div className="text-[#60A5FA] font-bold">Student S7</div>
                  <div className="text-slate-400">Class 7</div>
                </button>
                <button
                  type="button"
                  onClick={() => fillDemo("S17", "Student@123")}
                  className="rounded-lg bg-[#0F172A] hover:bg-slate-900 border border-slate-700 px-2.5 py-2 text-[11px] font-semibold text-slate-200 text-left"
                >
                  <div className="text-[#60A5FA] font-bold">Student S17</div>
                  <div className="text-slate-400">Class 9</div>
                </button>
                <button
                  type="button"
                  onClick={() => fillDemo("teacher@pocketmaster.edu", "Teacher@123")}
                  className="rounded-lg bg-[#0F172A] hover:bg-slate-900 border border-slate-700 px-2.5 py-2 text-[11px] font-semibold text-slate-200 text-left"
                >
                  <div className="text-[#FACC15] font-bold">Teacher T1</div>
                  <div className="text-slate-400">Heatmap</div>
                </button>
              </div>
            </div>
          )}
        </div>

        <p className="text-center text-xs text-slate-400">
          New student or teacher?{" "}
          <Link
            href="/register"
            className="text-[#FACC15] font-bold hover:underline inline-flex items-center gap-1"
          >
            Create an account <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
          </Link>
        </p>

        <div className="flex items-center justify-center gap-1.5 text-[11px] text-slate-500">
          <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
          <span>HttpOnly Auth.js sessions • Zero PII sent to Gemini</span>
        </div>
      </div>
    </div>
  );
}
