import { redirect } from "next/navigation";
import { LoginForm } from "@/components/auth/LoginForm";
import { isGoogleOAuthConfigured } from "@/lib/env";
import { getCurrentUser } from "@/server/auth/require-auth";

export const dynamic = "force-dynamic";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ callbackUrl?: string }>;
}) {
  const user = await getCurrentUser();
  if (user) {
    redirect(user.role === "teacher" ? "/teacher" : "/student");
  }

  const resolvedParams = await searchParams;
  const callbackUrl = resolvedParams.callbackUrl ?? "";

  return (
    <LoginForm
      googleEnabled={isGoogleOAuthConfigured()}
      callbackUrl={callbackUrl}
      showDemoHelpers={process.env.NODE_ENV !== "production"}
    />
  );
}
