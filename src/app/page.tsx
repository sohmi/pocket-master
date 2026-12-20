import Link from "next/link";
import {
  ArrowRight,
  BarChart3,
  GraduationCap,
  Layers,
  LogIn,
  ShieldCheck,
  Sparkles,
  UserPlus,
  Volume2,
} from "lucide-react";
import { getCurrentUser } from "@/server/auth/require-auth";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const user = await getCurrentUser();

  return (
    <main className="min-h-screen bg-[#0F172A] text-slate-50 flex flex-col justify-between">
      <div className="max-w-5xl w-full mx-auto px-4 sm:px-6 py-10 sm:py-16 space-y-10">
        <header className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex items-center gap-2 rounded-full bg-[#1E293B] border border-slate-700 px-3.5 py-1.5 text-xs font-semibold text-[#FACC15]">
              <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
              <span>NCERT Class 6–10 Mathematics • Protégé-Effect + Adaptive Practice</span>
            </div>

            {user ? (
              <Link
                href={user.role === "teacher" ? "/teacher" : "/student"}
                className="inline-flex items-center gap-2 rounded-xl bg-[#FACC15] hover:bg-yellow-300 px-4 py-2 text-xs font-extrabold text-[#0F172A] transition"
              >
                <span>
                  Continue as {user.code} ({user.role})
                </span>
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </Link>
            ) : (
              <div className="flex items-center gap-2">
                <Link
                  href="/login"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#1E293B] hover:bg-slate-700 border border-slate-700 px-3.5 py-2 text-xs font-bold text-white transition"
                >
                  <LogIn className="w-3.5 h-3.5 text-[#FACC15]" aria-hidden="true" />
                  <span>Sign In</span>
                </Link>
                <Link
                  href="/register"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#FACC15] hover:bg-yellow-300 px-3.5 py-2 text-xs font-extrabold text-[#0F172A] transition"
                >
                  <UserPlus className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Create Account</span>
                </Link>
              </div>
            )}
          </div>

          <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight text-white">
            Pocket Master
          </h1>
          <p className="max-w-2xl text-base sm:text-lg text-slate-300 leading-relaxed">
            Spot your exact math mistake, teach a confused AI classmate, and climb personalized{" "}
            <strong className="text-[#FACC15]">Easy → Medium → Hard</strong> similar problems
            generated from the exact question you&apos;re facing—paired with a live Teacher
            Misconception Heatmap.
          </p>
        </header>

        <section
          aria-label="Choose workspace"
          className="grid grid-cols-1 md:grid-cols-2 gap-6"
        >
          <Link
            href={user ? "/student" : "/login?callbackUrl=/student"}
            className="group rounded-2xl bg-[#1E293B] border border-slate-700/80 hover:border-[#FACC15] p-6 sm:p-7 flex flex-col justify-between gap-6 transition shadow-lg"
          >
            <div className="space-y-3">
              <div className="w-11 h-11 rounded-xl bg-[#3B82F6]/20 border border-[#3B82F6]/40 flex items-center justify-center text-[#60A5FA]">
                <GraduationCap className="w-6 h-6" aria-hidden="true" />
              </div>
              <h2 className="text-xl font-bold text-white">Student Companion (/student)</h2>
              <p className="text-sm text-slate-300 leading-relaxed">
                Snap handwritten work or pick Class 6–10 samples, teach your AI classmate in
                English, Hindi, or Marathi, and master any question with our{" "}
                <strong className="text-white">Easy → Medium → Hard Similar Problem Generator</strong>.
              </p>
            </div>
            <span className="inline-flex items-center gap-2 text-sm font-bold text-[#FACC15] group-hover:translate-x-1 transition">
              {user ? "Open Student Workspace" : "Sign In as Student"}{" "}
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </span>
          </Link>

          <Link
            href={user?.role === "teacher" ? "/teacher" : "/login?callbackUrl=/teacher"}
            className="group rounded-2xl bg-slate-50 text-slate-900 border border-slate-200 hover:border-blue-600 p-6 sm:p-7 flex flex-col justify-between gap-6 transition shadow-lg"
          >
            <div className="space-y-3">
              <div className="w-11 h-11 rounded-xl bg-blue-600/10 border border-blue-600/20 flex items-center justify-center text-blue-700">
                <BarChart3 className="w-6 h-6" aria-hidden="true" />
              </div>
              <h2 className="text-xl font-bold text-slate-900">Teacher Heatmap (/teacher)</h2>
              <p className="text-sm text-slate-600 leading-relaxed">
                Role-protected classroom analytics: filter by Class 6–10 &amp; NCERT Topic, inspect
                Top 5 recurring misconceptions, drill into exact student wrong steps, and grab a
                5-minute intervention.
              </p>
            </div>
            <span className="inline-flex items-center gap-2 text-sm font-bold text-blue-700 group-hover:translate-x-1 transition">
              {user?.role === "teacher" ? "Open Teacher Dashboard" : "Teacher Sign In"}{" "}
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </span>
          </Link>
        </section>

        <section className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2 text-xs text-slate-300">
          <div className="rounded-xl bg-[#1E293B]/70 border border-slate-800 p-4 flex items-start gap-3">
            <Layers className="w-4 h-4 text-[#FACC15] shrink-0 mt-0.5" aria-hidden="true" />
            <span>
              Infinite Easy ★ → Medium ★★ → Hard ★★★ similar problems generated from any question.
            </span>
          </div>
          <div className="rounded-xl bg-[#1E293B]/70 border border-slate-800 p-4 flex items-start gap-3">
            <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" aria-hidden="true" />
            <span>
              Auth.js v5 (Google + Credentials), RBAC teacher gating, in-memory photos &amp; zero PII
              to Gemini.
            </span>
          </div>
          <div className="rounded-xl bg-[#1E293B]/70 border border-slate-800 p-4 flex items-start gap-3">
            <Volume2 className="w-4 h-4 text-blue-400 shrink-0 mt-0.5" aria-hidden="true" />
            <span>Low-bandwidth Web Speech voice input &amp; read-aloud in English, हिंदी, मराठी.</span>
          </div>
        </section>
      </div>

      <footer className="border-t border-slate-800/80 py-4 px-6 text-center text-xs text-slate-400">
        Pocket Master MVP • Authenticated Student &amp; Teacher Edition
      </footer>
    </main>
  );
}
