import { auth } from "@/auth";
import { AppError } from "@/lib/errors";
import { prisma } from "@/server/db/client";
import {
  assertTeacherRole,
  toSafeUser,
  type AuthenticatedUser,
} from "./auth-service";

export async function getCurrentUser(): Promise<AuthenticatedUser | null> {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) return null;

  const dbUser = await prisma.user.findUnique({ where: { id: userId } });
  if (!dbUser) return null;
  return toSafeUser(dbUser);
}

export async function requireAuthenticatedUser(): Promise<AuthenticatedUser> {
  const user = await getCurrentUser();
  if (!user) {
    throw new AppError("UNAUTHORIZED", "Please sign in to continue.", 401);
  }
  return user;
}

export async function requireTeacherUser(): Promise<AuthenticatedUser> {
  const user = await requireAuthenticatedUser();
  assertTeacherRole(user);
  return user;
}
