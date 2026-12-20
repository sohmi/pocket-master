import { Prisma, type User } from "@prisma/client";
import { z } from "zod";
import { getEnv } from "@/lib/env";
import { AppError } from "@/lib/errors";
import type { SupportedLanguage } from "@/lib/samples";
import { prisma } from "@/server/db/client";
import { normalizeJoinCode } from "@/server/services/classroom-service";
import { hashPassword, timingSafeStringEqual, verifyPassword } from "./password";

export type UserRole = "student" | "teacher";

export const MAX_FAILED_LOGINS = 5;
export const LOGIN_LOCKOUT_MS = 15 * 60 * 1000;
const MAX_CODE_GENERATION_ATTEMPTS = 5;

export interface AuthenticatedUser {
  id: string;
  code: string;
  name: string;
  email: string | null;
  role: UserRole;
  class_name: string;
  preferred_language: SupportedLanguage;
  avatar_url: string | null;
}

const VALID_STUDENT_CLASSES = [
  "Class 6",
  "Class 7",
  "Class 8",
  "Class 9",
  "Class 10",
] as const;

export const RegisterInputSchema = z.object({
  name: z.string().trim().min(2, "Enter your full name (at least 2 characters).").max(80),
  email: z.string().trim().email("Enter a valid email address.").max(120),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters long.")
    .max(72, "Password must be 72 characters or fewer."),
  role: z.enum(["student", "teacher"]).default("student"),
  class_name: z.string().default("Class 8"),
  preferred_language: z.enum(["en", "hi", "mr"]).default("en"),
  teacherInviteCode: z.string().trim().optional(),
  classroomJoinCode: z.string().trim().max(16).optional(),
});

export type RegisterInput = z.infer<typeof RegisterInputSchema>;

export const ProfileUpdateSchema = z.object({
  class_name: z.enum(VALID_STUDENT_CLASSES),
  preferred_language: z.enum(["en", "hi", "mr"]),
});

export function toSafeUser(user: User): AuthenticatedUser {
  return {
    id: user.id,
    code: user.code,
    name: user.name,
    email: user.email ?? null,
    role: user.role === "teacher" ? "teacher" : "student",
    class_name: user.class_name,
    preferred_language:
      user.preferred_language === "hi" || user.preferred_language === "mr"
        ? user.preferred_language
        : "en",
    avatar_url: user.avatar_url ?? null,
  };
}

async function generateNextUserCode(role: UserRole): Promise<string> {
  const prefix = role === "teacher" ? "T" : "S";
  const existing = await prisma.user.findMany({
    where: { role },
    select: { code: true },
  });
  let maxNum = 0;
  for (const row of existing) {
    if (row.code.startsWith(prefix)) {
      const n = Number(row.code.slice(1));
      if (Number.isInteger(n) && n > maxNum) maxNum = n;
    }
  }
  return `${prefix}${maxNum + 1}`;
}

function getUniqueConstraintTargets(err: unknown): string[] {
  if (!(err instanceof Prisma.PrismaClientKnownRequestError) || err.code !== "P2002") {
    return [];
  }
  const target = err.meta?.target;
  if (Array.isArray(target)) return target.map(String);
  if (typeof target === "string") return [target];
  return [];
}

async function createUserWithUniqueCode(
  role: UserRole,
  buildData: (code: string) => Prisma.UserCreateInput,
): Promise<User> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= MAX_CODE_GENERATION_ATTEMPTS; attempt++) {
    const code = await generateNextUserCode(role);
    try {
      return await prisma.user.create({
        data: buildData(code),
      });
    } catch (err) {
      const targets = getUniqueConstraintTargets(err);
      if (targets.some((t) => t.includes("email"))) {
        throw new AppError(
          "EMAIL_IN_USE",
          "An account with this email already exists. Try signing in instead.",
          409,
        );
      }
      if (targets.some((t) => t.includes("code")) && attempt < MAX_CODE_GENERATION_ATTEMPTS) {
        lastError = err;
        continue;
      }
      throw err;
    }
  }
  throw lastError ?? new AppError("USER_CODE_CONFLICT", "Could not assign unique roll code.", 409);
}

export async function registerUser(rawInput: RegisterInput): Promise<AuthenticatedUser> {
  const input = RegisterInputSchema.parse(rawInput);
  const normalizedEmail = input.email.toLowerCase();

  if (input.role === "teacher") {
    const expectedCode = getEnv().TEACHER_INVITE_CODE.trim();
    const suppliedCode = (input.teacherInviteCode ?? "").trim();
    if (!expectedCode || !suppliedCode || !timingSafeStringEqual(suppliedCode, expectedCode)) {
      throw new AppError(
        "INVALID_TEACHER_CODE",
        "A valid Teacher Invite Code is required to create a Teacher account.",
        403,
      );
    }
  }

  const className =
    input.role === "teacher"
      ? "All Classes"
      : VALID_STUDENT_CLASSES.includes(input.class_name as (typeof VALID_STUDENT_CLASSES)[number])
        ? input.class_name
        : "Class 8";

  const existing = await prisma.user.findUnique({
    where: { email: normalizedEmail },
  });
  if (existing) {
    throw new AppError(
      "EMAIL_IN_USE",
      "An account with this email already exists. Try signing in instead.",
      409,
    );
  }

  let resolvedClassroomId: string | undefined;
  if (input.role === "student" && input.classroomJoinCode && input.classroomJoinCode.trim().length > 0) {
    const normalizedJoinCode = normalizeJoinCode(input.classroomJoinCode);
    const classroom = await prisma.classroom.findUnique({
      where: { join_code: normalizedJoinCode },
      select: { id: true },
    });
    if (!classroom) {
      throw new AppError(
        "CLASSROOM_NOT_FOUND",
        "No classroom matched that join code. Leave it blank or check the code with your teacher.",
        404,
      );
    }
    resolvedClassroomId = classroom.id;
  }

  const passwordHash = await hashPassword(input.password);
  const created = await createUserWithUniqueCode(input.role, (code) => ({
    code,
    name: input.name,
    email: normalizedEmail,
    password_hash: passwordHash,
    role: input.role,
    class_name: className,
    preferred_language: input.preferred_language,
    ...(resolvedClassroomId ? { classroom: { connect: { id: resolvedClassroomId } } } : {}),
  }));

  return toSafeUser(created);
}

export async function authenticateCredentials(
  identifier: string,
  plainPassword: string,
  now: Date = new Date(),
): Promise<AuthenticatedUser | null> {
  const trimmed = identifier.trim();
  if (!trimmed || !plainPassword) return null;

  const isEmail = trimmed.includes("@");
  const user = isEmail
    ? await prisma.user.findUnique({ where: { email: trimmed.toLowerCase() } })
    : await prisma.user.findUnique({ where: { code: trimmed.toUpperCase() } });

  if (!user || !user.password_hash) {
    return null;
  }

  // Account currently locked: return generic null so accounts cannot be enumerated
  if (user.locked_until && user.locked_until.getTime() > now.getTime()) {
    return null;
  }

  const lockExpired = Boolean(user.locked_until && user.locked_until.getTime() <= now.getTime());
  const baseFailures = lockExpired ? 0 : user.failed_login_count;

  const valid = await verifyPassword(plainPassword, user.password_hash);
  if (!valid) {
    const nextFailures = baseFailures + 1;
    const lockedUntil =
      nextFailures >= MAX_FAILED_LOGINS ? new Date(now.getTime() + LOGIN_LOCKOUT_MS) : null;
    await prisma.user.update({
      where: { id: user.id },
      data: {
        failed_login_count: nextFailures,
        locked_until: lockedUntil,
      },
    });
    return null;
  }

  if (user.failed_login_count !== 0 || user.locked_until !== null) {
    await prisma.user.update({
      where: { id: user.id },
      data: {
        failed_login_count: 0,
        locked_until: null,
      },
    });
  }

  return toSafeUser(user);
}

export async function upsertGoogleOAuthUser(params: {
  providerAccountId: string;
  email: string;
  name: string;
  avatarUrl?: string | null;
}): Promise<AuthenticatedUser> {
  const normalizedEmail = params.email.trim().toLowerCase();

  const existingAccount = await prisma.account.findUnique({
    where: {
      provider_provider_account_id: {
        provider: "google",
        provider_account_id: params.providerAccountId,
      },
    },
    include: { user: true },
  });
  if (existingAccount) {
    return toSafeUser(existingAccount.user);
  }

  // Link to existing user by verified Google email, or create a new student account
  let user = await prisma.user.findUnique({
    where: { email: normalizedEmail },
  });

  if (!user) {
    user = await createUserWithUniqueCode("student", (code) => ({
      code,
      name: params.name.trim() || normalizedEmail.split("@")[0] || "Student",
      email: normalizedEmail,
      avatar_url: params.avatarUrl ?? null,
      role: "student",
      class_name: "Class 8",
      preferred_language: "en",
    }));
  } else if (user.password_hash !== null || (!user.avatar_url && params.avatarUrl)) {
    // Google just proved email ownership: clear any pre-registered password_hash to prevent account takeover
    user = await prisma.user.update({
      where: { id: user.id },
      data: {
        password_hash: null,
        failed_login_count: 0,
        locked_until: null,
        ...(user.avatar_url ? {} : { avatar_url: params.avatarUrl ?? null }),
      },
    });
  }

  await prisma.account.create({
    data: {
      user_id: user.id,
      provider: "google",
      provider_account_id: params.providerAccountId,
    },
  });

  return toSafeUser(user);
}

export async function updateStudentProfile(
  userId: string,
  rawUpdate: { class_name: string; preferred_language: string },
): Promise<AuthenticatedUser> {
  const parsed = ProfileUpdateSchema.parse(rawUpdate);
  const updated = await prisma.user.update({
    where: { id: userId },
    data: {
      class_name: parsed.class_name,
      preferred_language: parsed.preferred_language,
    },
  });
  return toSafeUser(updated);
}

export function assertTeacherRole(
  user: Pick<AuthenticatedUser, "id" | "role" | "code" | "class_name"> | null | undefined,
): void {
  if (!user) {
    throw new AppError("UNAUTHORIZED", "Sign in required.", 401);
  }
  if (user.role !== "teacher") {
    throw new AppError(
      "FORBIDDEN_ROLE",
      "Teachers only: students cannot access the classroom analytics heatmap.",
      403,
    );
  }
}

export function assertSessionOwnership(
  user: Pick<AuthenticatedUser, "id" | "role"> | null | undefined,
  ownerStudentId: string,
  mode: "read" | "write" = "write",
): void {
  if (!user) {
    throw new AppError("UNAUTHORIZED", "Sign in required.", 401);
  }
  if (user.id === ownerStudentId) {
    return;
  }
  if (mode === "read" && user.role === "teacher") {
    return;
  }
  throw new AppError(
    "FORBIDDEN_SESSION_ACCESS",
    "You do not have access to another student's learning session.",
    403,
  );
}
