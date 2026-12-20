export default function TeacherLoading() {
  return (
    <div className="min-h-screen bg-[#F8FAFC] p-6">
      <div className="max-w-7xl mx-auto space-y-6 animate-pulse">
        <div className="h-16 rounded-2xl bg-slate-200" />
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className="h-36 rounded-2xl bg-slate-200" />
          <div className="lg:col-span-2 h-36 rounded-2xl bg-slate-200" />
        </div>
        <div className="h-96 rounded-2xl bg-slate-200" />
      </div>
    </div>
  );
}
