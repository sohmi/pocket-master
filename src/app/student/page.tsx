import { redirect } from "next/navigation";
import { StudentWorkspace } from "@/components/student/StudentWorkspace";
import { getEnv } from "@/lib/env";
import { getCurrentUser } from "@/server/auth/require-auth";
import { prisma } from "@/server/db/client";
import {
  getNotebookForClient,
  getStudentDashboardData,
  type ClientNotebookDto,
} from "@/server/services/notebook-service";
import { runSeed } from "../../../prisma/seed";

export const dynamic = "force-dynamic";

export default async function StudentPage({
  searchParams,
}: {
  searchParams: Promise<{ notebook?: string }>;
}) {
  const count = await prisma.user.count();
  if (count === 0) {
    await runSeed(prisma);
  }

  const currentUser = await getCurrentUser();
  if (!currentUser) {
    redirect("/login?callbackUrl=/student");
  }

  const resolvedParams = await searchParams;
  const requestedNotebookId = resolvedParams.notebook?.trim();

  let initialNotebook: ClientNotebookDto | null = null;
  if (requestedNotebookId) {
    try {
      initialNotebook = await getNotebookForClient(requestedNotebookId, currentUser);
    } catch {
      initialNotebook = null;
    }
  }

  const initialDashboard = await getStudentDashboardData(currentUser.id);
  const geminiConfigured = Boolean(getEnv().GEMINI_API_KEY.trim());

  return (
    <StudentWorkspace
      currentUser={currentUser}
      initialDashboard={initialDashboard}
      initialNotebook={initialNotebook}
      geminiConfigured={geminiConfigured}
    />
  );
}
