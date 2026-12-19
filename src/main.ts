import cron, { type ScheduledTask } from "node-cron";
import { BOT_COMMANDS, createMoshiBot, createTelegramDailySender } from "./bot/bot.js";
import { parseEnv } from "./config/env.js";
import { disconnectPrisma, getPrisma } from "./db/prisma.js";
import { createLogger } from "./lib/logger.js";
import { AiQuotaService } from "./modules/ai/ai-quota.service.js";
import { GeminiAiProvider } from "./modules/ai/gemini.provider.js";
import { AudioService } from "./modules/audio/audio.service.js";
import { EdgeTtsProvider } from "./modules/audio/edge-tts.provider.js";
import { KaiwaService } from "./modules/kaiwa/kaiwa.service.js";
import { KanjiService } from "./modules/kanji/kanji.service.js";
import { SchedulerService } from "./modules/scheduler/scheduler.service.js";
import { SrsService } from "./modules/srs/srs.service.js";
import { SweepService } from "./modules/sweep/sweep.service.js";
import { UsersService } from "./modules/users/users.service.js";
import { VocabService } from "./modules/vocab/vocab.service.js";
import { createHttpServer } from "./server.js";

async function bootstrap(): Promise<void> {
  const env = parseEnv();
  const logger = createLogger(env.LOG_LEVEL);
  const prisma = getPrisma();

  // Wire modular monolith dependencies
  const usersService = new UsersService(prisma, env.adminTelegramIdSet);
  const kanjiService = new KanjiService(prisma);
  const vocabService = new VocabService(prisma, kanjiService);
  const sweepService = new SweepService(prisma);
  const srsService = new SrsService(prisma);
  const ttsProvider = new EdgeTtsProvider(env.TTS_VOICE_FEMALE);
  const audioService = new AudioService(prisma, ttsProvider, logger, env.TTS_VOICE_FEMALE);

  let kaiwaService: KaiwaService | undefined;
  if (env.GEMINI_API_KEY) {
    const aiProvider = new GeminiAiProvider(env.GEMINI_API_KEY, env.GEMINI_MODEL, logger);
    const aiQuotaService = new AiQuotaService(prisma);
    kaiwaService = new KaiwaService(prisma, aiProvider, aiQuotaService, logger);
    logger.info({ model: env.GEMINI_MODEL }, "Gemini AI provider initialized for Kaiwa & Shadowing");
  } else {
    logger.warn("GEMINI_API_KEY not configured — /kaiwa and /shadow will stay inactive");
  }

  const bot = createMoshiBot({
    botToken: env.BOT_TOKEN,
    prisma,
    logger,
    allowPublicSignup: env.ALLOW_PUBLIC_SIGNUP,
    allowedTelegramIds: env.allowedTelegramIdSet,
    usersService,
    sweepService,
    vocabService,
    srsService,
    audioService,
    kaiwaService,
  });

  const dailySender = createTelegramDailySender(bot);
  const scheduler = new SchedulerService(prisma, dailySender, logger);

  const server = createHttpServer({
    botMode: env.BOT_MODE,
    cronSecret: env.CRON_SECRET,
    webhookSecret: env.WEBHOOK_SECRET || undefined,
    bot,
    logger,
    checkDatabaseHealth: async () => {
      await prisma.$queryRaw`SELECT 1`;
      return true;
    },
    runSchedulerTick: () => scheduler.runTick(),
  });

  await server.listen({ host: "0.0.0.0", port: env.PORT });
  logger.info({ port: env.PORT, mode: env.BOT_MODE }, "Moshi Moshi HTTP server listening");

  try {
    await bot.api.setMyCommands(BOT_COMMANDS);
  } catch (err) {
    logger.warn({ err }, "Could not register Telegram bot commands menu on startup");
  }

  let cronTask: ScheduledTask | undefined;

  if (env.BOT_MODE === "webhook") {
    const webhookUrl = env.WEBHOOK_URL;
    if (!webhookUrl) {
      throw new Error("WEBHOOK_URL is required in webhook mode");
    }
    await bot.api.setWebhook(webhookUrl, {
      secret_token: env.WEBHOOK_SECRET || undefined,
    });
    logger.info({ webhookUrl }, "Telegram webhook registered");
  } else {
    await bot.api.deleteWebhook({ drop_pending_updates: false });
    cronTask = cron.schedule(
      "*/5 * * * *",
      async () => {
        try {
          const summary = await scheduler.runTick();
          if (summary.sentDeliveries > 0 || summary.failedDeliveries > 0) {
            logger.info({ summary }, "Internal cron tick finished");
          }
        } catch (err) {
          logger.error({ err }, "Internal cron tick failed");
        }
      },
      { noOverlap: true },
    );

    void bot.start({
      onStart: (botInfo) => {
        logger.info({ username: botInfo.username }, "Moshi Moshi bot started in polling mode");
      },
    });
  }

  const shutdown = async (signal: string): Promise<void> => {
    logger.info({ signal }, "Shutting down Moshi Moshi gracefully...");
    if (cronTask) {
      await cronTask.stop();
    }
    if (env.BOT_MODE === "polling") {
      await bot.stop();
    }
    await server.close();
    await disconnectPrisma();
    process.exit(0);
  };

  process.once("SIGINT", () => void shutdown("SIGINT"));
  process.once("SIGTERM", () => void shutdown("SIGTERM"));
}

bootstrap().catch((err) => {
  console.error("Fatal startup error:", err);
  process.exit(1);
});
