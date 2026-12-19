import pino from "pino";

export function createLogger(level: string = process.env.LOG_LEVEL ?? "info") {
  return pino({
    level,
    redact: {
      paths: [
        "BOT_TOKEN",
        "GEMINI_API_KEY",
        "DATABASE_URL",
        "DATABASE_URL_UNPOOLED",
        "DIRECT_URL",
        "CRON_SECRET",
        "WEBHOOK_SECRET",
        "req.headers['x-cron-secret']",
        "req.headers['x-telegram-bot-api-secret-token']",
        "req.headers.authorization",
      ],
      censor: "[REDACTED]",
    },
  });
}

export type AppLogger = ReturnType<typeof createLogger>;
