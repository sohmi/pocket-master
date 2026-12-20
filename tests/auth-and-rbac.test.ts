import { beforeAll, describe, expect, it } from "vitest";
import { prisma } from "@/server/db/client";
import { runSeed } from "../prisma/seed";
import { hashPassword, verifyPassword } from "@/server/auth/password";
import {
  assertSessionOwnership,
  assertTeacherRole,
  authenticateCredentials,
  registerUser,
  updateStudentProfile,
} from "@/server/auth/auth-service";
import { assertZeroPiiInObject } from "@/server/prompts/templates";

describe("Password Hashing (Node scrypt + timingSafeEqual)", () => {
  it("hashes with unique random salts and verifies accurately", async () => {
    const h1 = await hashPassword("Student@123");
    const h2 = await hashPassword("Student@123");

    expect(h1).not.toBe(h2);
    expect(h1.startsWith("scrypt$")).toBe(true);
    expect(await verifyPassword("Student@123", h1)).toBe(true);
    expect(await verifyPassword("WrongPassword1", h1)).toBe(false);
    expect(await verifyPassword("Student@123", "corrupted-hash")).toBe(false);
  });
});

describe("Registration, Credentials Auth, and Teacher Invite Protection", () => {
  let seededStudentPassword = "";

  beforeAll(async () => {
    process.env.TEACHER_INVITE_CODE = "TEST-TEACHER-SECRET";
    process.env.SEED_RESET = "true";
    const summary = await runSeed(prisma);
    seededStudentPassword = summary.studentPassword;
  });

  it("allows open Student registration with auto-generated roll code and never exposes password_hash", async () => {
    const created = await registerUser({
      name: "Neha Kulkarni",
      email: "neha.kulkarni@example.com",
      password: "Password@123",
      role: "student",
      class_name: "Class 8",
      preferred_language: "mr",
    });

    expect(created.role).toBe("student");
    expect(created.code).toMatch(/^S\d+$/);
    expect(created.class_name).toBe("Class 8");
    expect("password_hash" in created).toBe(false);

    // Duplicate email rejected with 409
    await expect(
      registerUser({
        name: "Duplicate User",
        email: "neha.kulkarni@example.com",
        password: "Password@123",
        role: "student",
        class_name: "Class 8",
        preferred_language: "en",
      }),
    ).rejects.toMatchObject({ status: 409, code: "EMAIL_IN_USE" });
  });

  it("blocks Teacher registration without valid TEACHER_INVITE_CODE and allows with exact code", async () => {
    await expect(
      registerUser({
        name: "Sneaky Student",
        email: "sneaky@example.com",
        password: "Password@123",
        role: "teacher",
        class_name: "All Classes",
        preferred_language: "en",
        teacherInviteCode: "WRONG-CODE",
      }),
    ).rejects.toMatchObject({ status: 403, code: "INVALID_TEACHER_CODE" });

    const teacher = await registerUser({
      name: "Mr. Rajesh Joshi",
      email: "rajesh.joshi@school.edu",
      password: "Teacher@123",
      role: "teacher",
      class_name: "All Classes",
      preferred_language: "hi",
      teacherInviteCode: "TEST-TEACHER-SECRET",
    });

    expect(teacher.role).toBe("teacher");
    expect(teacher.code).toMatch(/^T\d+$/);
  });

  it("authenticates seeded students by either Roll Code (S7) or Email", async () => {
    const byCode = await authenticateCredentials("s7", seededStudentPassword);
    expect(byCode).not.toBeNull();
    expect(byCode?.code).toBe("S7");
    expect(byCode?.role).toBe("student");

    const byEmail = await authenticateCredentials("s7@pocketmaster.edu", seededStudentPassword);
    expect(byEmail?.id).toBe(byCode?.id);

    const wrongPwd = await authenticateCredentials("S7", "NotThePassword");
    expect(wrongPwd).toBeNull();
  });
});

describe("RBAC, Anti-IDOR Ownership Guards, and Zero-PII Protection", () => {
  it("blocks students from teacher role endpoints and prevents cross-student session IDOR", () => {
    expect(() =>
      assertTeacherRole({ id: "u1", role: "student", code: "S1", class_name: "Class 6" }),
    ).toThrow(/FORBIDDEN_ROLE|Teachers only/i);

    expect(() =>
      assertTeacherRole({ id: "t1", role: "teacher", code: "T1", class_name: "All Classes" }),
    ).not.toThrow();

    // Anti-IDOR: Student A cannot access Student B's session
    expect(() =>
      assertSessionOwnership(
        { id: "student_A", role: "student" },
        "student_B",
        "write",
      ),
    ).toThrow(/access/i);

    // Owner allowed
    expect(() =>
      assertSessionOwnership(
        { id: "student_A", role: "student" },
        "student_A",
        "write",
      ),
    ).not.toThrow();
  });

  it("allows student profile update of class_name/language only and blocks PII keys from LLM prompts", async () => {
    const s7 = await prisma.user.findUniqueOrThrow({ where: { code: "S7" } });
    const updated = await updateStudentProfile(s7.id, {
      class_name: "Class 8",
      preferred_language: "hi",
    });
    expect(updated.class_name).toBe("Class 8");
    expect(updated.preferred_language).toBe("hi");
    expect(updated.role).toBe("student");

    expect(() =>
      assertZeroPiiInObject({ email: "s7@pocketmaster.edu", password_hash: "scrypt$..." }),
    ).toThrow(/PII_VIOLATION/);
  });
});
