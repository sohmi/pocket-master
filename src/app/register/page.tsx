import { redirect } from "next/navigation";
import { RegisterForm } from "@/components/auth/RegisterForm";
import { isGoogleOAuthConfigured } from "@/lib/env";
import { getCurrentUser } from "@/server/auth/require-auth";

export const dynamic = "force-dynamic";

export default async function RegisterPage() {
  const user = await getCurrentUser();
  if (user) {
    redirect(user.role === "teacher" ? "/teacher" : "/student");
  }

  return <RegisterForm googleEnabled={isGoogleOAuthConfigured()} />;
}
