import { redirect } from "next/navigation";
import { TeacherDashboard } from "@/components/teacher/TeacherDashboard";
import { getCurrentUser } from "@/server/auth/require-auth";
import { listTeacherClassrooms } from "@/server/services/classroom-service";
import { getTeacherHeatmapData } from "@/server/services/heatmap-service";

export const dynamic = "force-dynamic";

export default async function TeacherPage() {
  const currentUser = await getCurrentUser();
  if (!currentUser) {
    redirect("/login?callbackUrl=/teacher");
  }
  // Strict RBAC: Students cannot open Teacher Analytics Dashboard
  if (currentUser.role !== "teacher") {
    redirect("/student");
  }

  const [initialData, initialClassrooms] = await Promise.all([
    getTeacherHeatmapData({
      teacherId: currentUser.id,
      grade: "All Classes",
      topic: "All Topics",
    }),
    listTeacherClassrooms(currentUser.id),
  ]);

  return (
    <TeacherDashboard
      initialData={initialData}
      teacherUser={currentUser}
      initialClassrooms={initialClassrooms}
    />
  );
}
