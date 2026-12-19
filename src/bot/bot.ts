import type { PrismaClient } from "@prisma/client";
import { Bot, session } from "grammy";
import { createInitialSession, PrismaSessionStorage } from "../db/grammy-session.js";
import type { AppLogger } from "../lib/logger.js";
import type { AudioService } from "../modules/audio/audio.service.js";
import type {
  DailyDispatchPayload,
  DailyMessageSender,
  EveningKaiwaDispatchPayload,
} from "../modules/scheduler/scheduler.service.js";
import type { KaiwaService } from "../modules/kaiwa/kaiwa.service.js";
import type { SrsService } from "../modules/srs/srs.service.js";
import type { SweepService } from "../modules/sweep/sweep.service.js";
import type { UsersService } from "../modules/users/users.service.js";
import type { VocabService } from "../modules/vocab/vocab.service.js";
import type { BotContext } from "./context.js";
import { registerKaiwaHandlers } from "./handlers/kaiwa.handler.js";
import { registerPrivacyHandlers } from "./handlers/privacy.handler.js";
import { registerReviewHandlers } from "./handlers/review.handler.js";
import { registerSettingsHandlers } from "./handlers/settings.handler.js";
import { registerStartAndProgressHandlers } from "./handlers/start.handler.js";
import { registerSweepHandlers } from "./handlers/sweep.handler.js";
import { registerVocabHandlers } from "./handlers/vocab.handler.js";
import { eveningKaiwaDeliveryKeyboard, morningDeliveryKeyboard } from "./keyboards.js";
import { createSecurityMiddleware } from "./middleware/security.middleware.js";
import {
  renderEveningKaiwaDeliveryMessage,
  renderMorningDeliveryMessage,
} from "./templates.js";

export interface BotDependencies {
  botToken: string;
  prisma: PrismaClient;
  logger: AppLogger;
  allowPublicSignup: boolean;
  allowedTelegramIds: Set<bigint>;
  usersService: UsersService;
  sweepService: SweepService;
  vocabService: VocabService;
  srsService: SrsService;
  audioService: AudioService;
  kaiwaService?: KaiwaService;
}

export const BOT_COMMANDS = [
  { command: "start", description: "Bắt đầu & chọn lộ trình học" },
  { command: "sweep", description: "Quét lỗ hổng nhanh N5→N2" },
  { command: "vocab", description: "Học thẻ từ mới + Kanji Hán Việt" },
  { command: "review", description: "Ôn tập thông minh FSRS" },
  { command: "kaiwa", description: "Luyện nói Micro-Kaiwa Voice & Text" },
  { command: "shadow", description: "Luyện phát âm Shadowing 1 phút" },
  { command: "roadmap", description: "Tiến độ & đếm ngược JLPT N2" },
  { command: "settings", description: "Cài đặt giai đoạn, cap ôn, Romaji" },
  { command: "delete_me", description: "Xóa toàn bộ dữ liệu tài khoản" },
  { command: "help", description: "Hướng dẫn sử dụng nhanh" },
];

export function createMoshiBot(deps: BotDependencies): Bot<BotContext> {
  const bot = new Bot<BotContext>(deps.botToken);
  const sessionStorage = new PrismaSessionStorage(deps.prisma);

  // Layer 1-3 Security runs BEFORE Postgres session I/O so strangers touch zero DB resources!
  bot.use(
    createSecurityMiddleware({
      allowPublicSignup: deps.allowPublicSignup,
      allowedTelegramIds: deps.allowedTelegramIds,
      logger: deps.logger,
    }),
  );

  bot.use(
    session({
      initial: createInitialSession,
      storage: sessionStorage,
      getSessionKey: (ctx) => (ctx.from?.id ? `tg:${ctx.from.id}` : undefined),
    }),
  );

  registerStartAndProgressHandlers(bot, { usersService: deps.usersService });
  registerSweepHandlers(bot, {
    usersService: deps.usersService,
    sweepService: deps.sweepService,
    vocabService: deps.vocabService,
    audioService: deps.audioService,
  });
  registerVocabHandlers(bot, {
    usersService: deps.usersService,
    vocabService: deps.vocabService,
    audioService: deps.audioService,
  });
  registerReviewHandlers(bot, {
    usersService: deps.usersService,
    srsService: deps.srsService,
    vocabService: deps.vocabService,
    audioService: deps.audioService,
  });
  registerSettingsHandlers(bot, { usersService: deps.usersService });
  registerPrivacyHandlers(bot, {
    usersService: deps.usersService,
    sessionStorage,
  });
  registerKaiwaHandlers(bot, {
    botToken: deps.botToken,
    usersService: deps.usersService,
    kaiwaService: deps.kaiwaService,
    audioService: deps.audioService,
    logger: deps.logger,
  });

  bot.catch(async (err) => {
    deps.logger.error(
      { err: err.error, updateId: err.ctx.update.update_id },
      "Unhandled grammY update error",
    );
    try {
      await err.ctx.reply(
        "Moshi Moshi gặp chút trục trặc kỹ thuật 😅 Bạn thử bấm lại hoặc gõ /help nhé!",
      );
    } catch {
      // Avoid cascading errors if Telegram chat is unreachable
    }
  });

  return bot;
}

export function createTelegramDailySender(bot: Bot<BotContext>): DailyMessageSender {
  return {
    async sendDailyMorningPrompt(
      payload: DailyDispatchPayload,
    ): Promise<{ chatId: bigint; messageId: number }> {
      const chatIdStr = payload.telegramId.toString();
      const html = renderMorningDeliveryMessage({
        deliveryType: payload.deliveryType,
        itemCount: payload.itemCount,
        dueReviewCount: payload.dueReviewCount,
        phase: payload.phase,
      });
      const keyboard = morningDeliveryKeyboard(
        payload.deliveryType,
        payload.itemCount,
        payload.dueReviewCount,
      );

      const sent = await bot.api.sendMessage(chatIdStr, html, {
        parse_mode: "HTML",
        reply_markup: keyboard,
      });

      return {
        chatId: BigInt(sent.chat.id),
        messageId: sent.message_id,
      };
    },

    async sendDailyEveningKaiwaPrompt(
      payload: EveningKaiwaDispatchPayload,
    ): Promise<{ chatId: bigint; messageId: number }> {
      const chatIdStr = payload.telegramId.toString();
      const html = renderEveningKaiwaDeliveryMessage(payload.preferredTrack);
      const keyboard = eveningKaiwaDeliveryKeyboard(payload.preferredTrack);

      const sent = await bot.api.sendMessage(chatIdStr, html, {
        parse_mode: "HTML",
        reply_markup: keyboard,
      });

      return {
        chatId: BigInt(sent.chat.id),
        messageId: sent.message_id,
      };
    },
  };
}
