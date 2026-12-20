export default function StudentLoading() {
  return (
    <div className="min-h-screen bg-[#0F172A] text-slate-100 p-4 sm:p-6">
      <div className="max-w-3xl mx-auto space-y-5 animate-pulse">
        <div className="h-14 rounded-2xl bg-[#1E293B]" />
        <div className="h-72 rounded-2xl bg-[#1E293B]" />
        <div className="h-40 rounded-2xl bg-[#1E293B]" />
      </div>
    </div>
  );
}
