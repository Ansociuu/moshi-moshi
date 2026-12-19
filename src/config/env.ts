import dotenv from "dotenv";
import { z } from "zod";

// Load .env first, then .env.local (populated by `neon init`) without overriding shell env
dotenv.config({ path: ".env.local", quiet: true });
dotenv.config({ path: ".env", quiet: true });

const EnvSchema = z
  .object({
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
    PORT: z.coerce.number().int().min(1).max(65535).default(3000),
    LOG_LEVEL: z.enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"]).default("info"),
    CRON_SECRET: z.string().min(8, "CRON_SECRET must be at least 8 characters"),

    BOT_TOKEN: z.string().min(10, "BOT_TOKEN is required"),
    BOT_MODE: z.enum(["polling", "webhook"]).default("polling"),
    WEBHOOK_URL: z.string().url().optional().or(z.literal("")),
    WEBHOOK_SECRET: z.string().optional().or(z.literal("")),

    DATABASE_URL: z.string().min(1, "DATABASE_URL is required"),
    DATABASE_URL_UNPOOLED: z.string().min(1, "DATABASE_URL_UNPOOLED is required"),

    TTS_PROVIDER: z.enum(["edge"]).default("edge"),
    TTS_VOICE_FEMALE: z.string().default("ja-JP-NanamiNeural"),
    TTS_VOICE_MALE: z.string().default("ja-JP-KeitaNeural"),

    ADMIN_TELEGRAM_IDS: z.string().optional().default(""),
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
  });

export type AppEnv = z.infer<typeof EnvSchema> & {
  adminTelegramIdSet: Set<bigint>;
};

export function parseEnv(raw: Record<string, string | undefined> = process.env): AppEnv {
  const parsed = EnvSchema.safeParse(raw);
  if (!parsed.success) {
    const details = parsed.error.issues
      .map((i) => `${i.path.join(".") || "env"}: ${i.message}`)
      .join("; ");
    throw new Error(`Invalid environment configuration: ${details}`);
  }

  const adminTelegramIdSet = new Set<bigint>();
  for (const part of parsed.data.ADMIN_TELEGRAM_IDS.split(",")) {
    const trimmed = part.trim();
    if (trimmed && /^\d+$/.test(trimmed)) {
      adminTelegramIdSet.add(BigInt(trimmed));
    }
  }

  return {
    ...parsed.data,
    adminTelegramIdSet,
  };
}
