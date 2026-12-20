import { z } from "zod";

const EnvSchema = z.object({
  DATABASE_URL: z.string().min(1).default("file:./dev.db"),
  AUTH_SECRET: z.string().default(""),
  GOOGLE_CLIENT_ID: z.string().default(""),
  GOOGLE_CLIENT_SECRET: z.string().default(""),
  TEACHER_INVITE_CODE: z.string().default(""),
  GEMINI_API_KEY: z.string().default(""),
  GEMINI_DIAGNOSIS_MODEL: z.string().min(1).default("gemini-3.8-flash"),
  GEMINI_CHAT_MODEL: z.string().min(1).default("gemini-3.5-flash-lite"),
  GEMINI_GRADING_FALLBACK_MODEL: z.string().min(1).default("gemini-3.5-flash-lite"),
  GEMINI_FALLBACK_MODELS: z.string().default("gemini-3.8-flash,gemini-3.6-flash,gemini-flash-latest"),
  GEMINI_TIMEOUT_MS: z.coerce.number().int().min(1000).max(120000).default(35000),
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
});

export type AppEnv = z.infer<typeof EnvSchema>;

export function getEnv(): AppEnv {
  const parsed = EnvSchema.safeParse({
    DATABASE_URL: process.env.DATABASE_URL ?? "file:./dev.db",
    AUTH_SECRET: process.env.AUTH_SECRET ?? "",
    GOOGLE_CLIENT_ID: process.env.GOOGLE_CLIENT_ID ?? "",
    GOOGLE_CLIENT_SECRET: process.env.GOOGLE_CLIENT_SECRET ?? "",
    TEACHER_INVITE_CODE: process.env.TEACHER_INVITE_CODE ?? "",
    GEMINI_API_KEY: process.env.GEMINI_API_KEY ?? "",
    GEMINI_DIAGNOSIS_MODEL: process.env.GEMINI_DIAGNOSIS_MODEL ?? "gemini-3.8-flash",
    GEMINI_CHAT_MODEL: process.env.GEMINI_CHAT_MODEL ?? "gemini-3.5-flash-lite",
    GEMINI_GRADING_FALLBACK_MODEL:
      process.env.GEMINI_GRADING_FALLBACK_MODEL ?? "gemini-3.5-flash-lite",
    GEMINI_FALLBACK_MODELS:
      process.env.GEMINI_FALLBACK_MODELS ?? "gemini-3.8-flash,gemini-3.6-flash,gemini-flash-latest",
    GEMINI_TIMEOUT_MS: process.env.GEMINI_TIMEOUT_MS ?? "35000",
    NODE_ENV: process.env.NODE_ENV ?? "development",
  });

  if (!parsed.success) {
    throw new Error(`Invalid environment configuration: ${parsed.error.message}`);
  }
  return parsed.data;
}

export function isGoogleOAuthConfigured(): boolean {
  const env = getEnv();
  return Boolean(env.GOOGLE_CLIENT_ID.trim() && env.GOOGLE_CLIENT_SECRET.trim());
}

export function getModelChain(task: "diagnosis" | "chat" | "grading"): string[] {
  const env = getEnv();
  const primary =
    task === "diagnosis"
      ? env.GEMINI_DIAGNOSIS_MODEL
      : task === "chat"
        ? env.GEMINI_CHAT_MODEL
        : env.GEMINI_GRADING_FALLBACK_MODEL;

  const fallbacks = env.GEMINI_FALLBACK_MODELS.split(",")
    .map((m) => m.trim())
    .filter((m) => m.length > 0 && m !== primary);

  return [primary, ...fallbacks];
}
