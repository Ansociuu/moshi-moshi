import dotenv from "dotenv";
import { z } from "zod";

// Load .env.local (managed by Neon CLI) first, then .env without overriding existing env vars
dotenv.config({ path: ".env.local", quiet: true });
dotenv.config({ path: ".env", quiet: true });

function parseTelegramIdSet(raw: string): Set<bigint> {
  const result = new Set<bigint>();
  for (const part of raw.split(",")) {
    const trimmed = part.trim();
    if (trimmed && /^\d+$/.test(trimmed)) {
      result.add(BigInt(trimmed));
    }
  }
  return result;
}

const BooleanEnvSchema = z
  .enum(["true", "false", "1", "0", ""])
  .optional()
  .default("false")
  .transform((v) => v === "true" || v === "1");

const EnvSchema = z
  .object({
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
    PORT: z.coerce.number().int().min(1).max(65535).default(3000),
    LOG_LEVEL: z
      .enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"])
      .default("info"),
    CRON_SECRET: z.string().min(8, "CRON_SECRET must be at least 8 characters"),

    BOT_TOKEN: z.string().min(10, "BOT_TOKEN is required"),
    BOT_MODE: z.enum(["polling", "webhook"]).default("polling"),
    WEBHOOK_URL: z.string().url().optional().or(z.literal("")),
    WEBHOOK_SECRET: z.string().optional().or(z.literal("")),

    DATABASE_URL: z.string().min(1, "DATABASE_URL is required"),
    DATABASE_URL_UNPOOLED: z.string().min(1, "DATABASE_URL_UNPOOLED is required"),

    // AI Provider (Gemini multimodal: text + voice OGG + vision)
    AI_PROVIDER: z.enum(["gemini"]).default("gemini"),
    GEMINI_API_KEY: z.string().optional().default(""),
    GEMINI_MODEL: z.string().default("gemini-3.5-flash-lite"),
    DEFAULT_DAILY_AI_QUOTA: z.coerce.number().int().min(1).max(500).default(30),

    TTS_PROVIDER: z.enum(["edge"]).default("edge"),
    TTS_VOICE_FEMALE: z.string().default("ja-JP-NanamiNeural"),
    TTS_VOICE_MALE: z.string().default("ja-JP-KeitaNeural"),

    // Security & Access Control (fail-closed by default for personal assistant mode)
    ALLOW_PUBLIC_SIGNUP: BooleanEnvSchema,
    ADMIN_TELEGRAM_IDS: z.string().optional().default(""),
    ALLOWED_TELEGRAM_IDS: z.string().optional().default(""),
  })
  .superRefine((val, ctx) => {
    if (val.BOT_MODE === "webhook") {
      if (!val.WEBHOOK_URL) {
        ctx.addIssue({
          code: "custom",
          path: ["WEBHOOK_URL"],
          message: "WEBHOOK_URL is required when BOT_MODE=webhook",
        });
      }
      if (!val.WEBHOOK_SECRET || val.WEBHOOK_SECRET.length < 8) {
        ctx.addIssue({
          code: "custom",
          path: ["WEBHOOK_SECRET"],
          message: "WEBHOOK_SECRET (>= 8 chars) is required when BOT_MODE=webhook",
        });
      }
    }

    const admins = parseTelegramIdSet(val.ADMIN_TELEGRAM_IDS);
    const allowed = parseTelegramIdSet(val.ALLOWED_TELEGRAM_IDS);
    if (!val.ALLOW_PUBLIC_SIGNUP && admins.size === 0 && allowed.size === 0) {
      ctx.addIssue({
        code: "custom",
        path: ["ADMIN_TELEGRAM_IDS"],
        message:
          "At least one Telegram ID must be set in ADMIN_TELEGRAM_IDS or ALLOWED_TELEGRAM_IDS when ALLOW_PUBLIC_SIGNUP=false",
      });
    }
  });

export type AppEnv = z.infer<typeof EnvSchema> & {
  adminTelegramIdSet: Set<bigint>;
  allowedTelegramIdSet: Set<bigint>;
};

export function parseEnv(raw: Record<string, string | undefined> = process.env): AppEnv {
  const parsed = EnvSchema.safeParse(raw);
  if (!parsed.success) {
    const details = parsed.error.issues
      .map((i) => `${i.path.join(".") || "env"}: ${i.message}`)
      .join("; ");
    throw new Error(`Invalid environment configuration: ${details}`);
  }

  const adminTelegramIdSet = parseTelegramIdSet(parsed.data.ADMIN_TELEGRAM_IDS);
  const allowedTelegramIdSet = new Set<bigint>([
    ...adminTelegramIdSet,
    ...parseTelegramIdSet(parsed.data.ALLOWED_TELEGRAM_IDS),
  ]);

  return {
    ...parsed.data,
    adminTelegramIdSet,
    allowedTelegramIdSet,
  };
}
