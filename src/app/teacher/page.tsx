import { redirect } from "next/navigation";
import { TeacherDashboard } from "@/components/teacher/TeacherDashboard";
import { getCurrentUser } from "@/server/auth/require-auth";
import { prisma } from "@/server/db/client";
import { getTeacherHeatmapData } from "@/server/services/heatmap-service";
import { runSeed } from "../../../prisma/seed";

export const dynamic = "force-dynamic";

export default async function TeacherPage() {
  const count = await prisma.user.count();
  if (count === 0) {
    await runSeed(prisma);
  }

  const currentUser = await getCurrentUser();
  if (!currentUser) {
    redirect("/login?callbackUrl=/teacher");
  }
  // Strict RBAC: Students cannot open Teacher Analytics Dashboard
  if (currentUser.role !== "teacher") {
    redirect("/student");
  }

  const initialData = await getTeacherHeatmapData({
    grade: "All Classes",
    topic: "All Topics",
  });

  return <TeacherDashboard initialData={initialData} teacherUser={currentUser} />;
}
