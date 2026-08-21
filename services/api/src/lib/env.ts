import "dotenv/config";
import { z } from "zod";

/**
 * Every lib/*.ts client (prisma.ts, razorpay.ts, supabase.ts,
 * ai.service.ts) already guards its own required env var at import
 * time. That's fine as a last-resort safety net, but it means a
 * misconfigured deployment fails on whichever var happens to be
 * checked first, one at a time, across several redeploys. This runs
 * once at process startup — before any of those modules are even
 * imported (see server.ts) — and reports every problem in one shot.
 */
const envSchema = z.object({
  DATABASE_URL: z
    .string()
    .min(1, "DATABASE_URL is required"),

  RAZORPAY_KEY_ID: z
    .string()
    .min(1, "RAZORPAY_KEY_ID is required"),

  RAZORPAY_KEY_SECRET: z
    .string()
    .min(1, "RAZORPAY_KEY_SECRET is required"),

  RAZORPAY_WEBHOOK_SECRET: z
    .string()
    .min(1, "RAZORPAY_WEBHOOK_SECRET is required"),

  SUPABASE_URL: z
    .string()
    .url("SUPABASE_URL must be a valid URL"),

  SUPABASE_SERVICE_ROLE_KEY: z
    .string()
    .min(1, "SUPABASE_SERVICE_ROLE_KEY is required"),

  GEMINI_API_KEY: z
    .string()
    .min(1, "GEMINI_API_KEY is required"),

  FRONTEND_URL: z
    .string()
    .url("FRONTEND_URL must be a valid URL")
    .optional(),

  PORT: z.coerce
    .number()
    .int()
    .positive()
    .optional(),

  PLATFORM_FEE_PERCENT: z.coerce
    .number()
    .min(0)
    .max(100)
    .optional(),

  RAZORPAY_PAYOUTS_ENABLED: z
    .enum(["true", "false"])
    .optional(),

  NODE_ENV: z
    .enum(["development", "test", "production"])
    .optional(),
});

export type Env = z.infer<typeof envSchema>;

let cachedEnv: Env | undefined;

export function validateEnv(): Env {
  if (cachedEnv) {
    return cachedEnv;
  }

  const result = envSchema.safeParse(process.env);

  if (!result.success) {
    const issues = result.error.issues
      .map(
        (issue) =>
          `  - ${issue.path.join(".") || "(root)"}: ${issue.message}`,
      )
      .join("\n");

    console.error(
      `\nInvalid or missing environment configuration:\n${issues}\n`,
    );

    throw new Error(
      "Environment validation failed. See errors above.",
    );
  }

  cachedEnv = result.data;

  return cachedEnv;
}
