import type { MiddlewareFn } from "grammy";
import { TtlLruCache } from "../../lib/cache.js";
import type { AppLogger } from "../../lib/logger.js";
import type { BotContext } from "../context.js";
import { safeAnswerCallback } from "../ui.js";

export interface SecurityMiddlewareOptions {
  allowPublicSignup: boolean;
  allowedTelegramIds: Set<bigint>;
  logger: AppLogger;
  /** Max general updates per user inside rateWindowMs (default: 20 per 10s) */
  maxUpdatesPerWindow?: number;
  rateWindowMs?: number;
  /** Minimum interval between TTS audio requests per user (default: 1500ms) */
  audioCooldownMs?: number;
  /** Minimum interval between AI generation triggers per user (default: 2000ms) */
  aiCooldownMs?: number;
}

const AUDIO_CALLBACK_REGEX = /^(sw:aud:\d+|vc:(aud|exa):\d+|rv:aud|kw:aud|sh:aud)$/;
const AI_CALLBACK_REGEX = /^(kw:start:[A-Z_]+|kw:pick:\d+|kw:end|sh:new|go:shadow)$/;

/**
 * 3-layer Telegram Bot security & stability middleware:
 * 1) Private-chat-only + Whitelist Access Control (runs BEFORE Postgres session I/O!).
 * 2) Per-user sliding-window rate limiter + stricter TTS audio & AI cooldowns.
 * 3) Per-user in-flight serialization preventing double-tap/concurrent AI & FSRS race conditions.
 */
export function createSecurityMiddleware(
  options: SecurityMiddlewareOptions,
): MiddlewareFn<BotContext> {
  const maxUpdates = options.maxUpdatesPerWindow ?? 20;
  const windowMs = options.rateWindowMs ?? 10_000;
  const audioCooldownMs = options.audioCooldownMs ?? 1_500;
  const aiCooldownMs = options.aiCooldownMs ?? 2_000;

  // Bounded caches avoid memory exhaustion even under sustained spam
  const strangerReplyThrottle = new TtlLruCache<string, true>(5_000, 60_000);
  const userRateHistory = new TtlLruCache<string, number[]>(5_000, windowMs * 2);
  const audioCooldown = new TtlLruCache<string, true>(5_000, audioCooldownMs);
  const aiCooldown = new TtlLruCache<string, true>(5_000, aiCooldownMs);
  const inFlightUsers = new Set<string>();

  return async (ctx, next) => {
    const fromId = ctx.from?.id;
    const chatType = ctx.chat?.type;

    // 1a) Block group/supergroup/channel usage — Moshi Moshi is a 1-on-1 personal tutor
    if (chatType && chatType !== "private") {
      options.logger.warn({ chatType, fromId }, "Ignored non-private chat update");
      return;
    }

    if (!fromId) {
      return;
    }

    const userKey = String(fromId);
    const tgId = BigInt(fromId);

    // 1b) Access Control Whitelist (fail-closed in personal mode)
    if (!options.allowPublicSignup && !options.allowedTelegramIds.has(tgId)) {
      options.logger.warn({ telegramId: userKey }, "Blocked unauthorized Telegram user");
      if (ctx.callbackQuery) {
        await safeAnswerCallback(ctx, "Bot đang ở chế độ riêng tư 🌸");
        return;
      }
      if (!strangerReplyThrottle.get(userKey)) {
        strangerReplyThrottle.set(userKey, true);
        await ctx.reply(
          "こんにちは！Moshi Moshi hiện đang ở chế độ trợ lý cá nhân kín 🌸 Cảm ơn bạn đã ghé thăm nhé!",
        );
      }
      return;
    }

    // 2a) Sliding-window per-user rate limiting
    const now = Date.now();
    const recent = (userRateHistory.get(userKey, now) ?? []).filter((ts) => now - ts < windowMs);
    if (recent.length >= maxUpdates) {
      options.logger.warn({ telegramId: userKey }, "Rate limit exceeded for Telegram user");
      if (ctx.callbackQuery) {
        await safeAnswerCallback(ctx, "Bạn bấm hơi nhanh rồi, đợi vài giây nhé 🌸");
      }
      return;
    }
    recent.push(now);
    userRateHistory.set(userKey, recent, windowMs * 2, now);

    const cbData = ctx.callbackQuery?.data;

    // 2b) Stricter cooldown for audio synthesis callbacks
    if (cbData && AUDIO_CALLBACK_REGEX.test(cbData)) {
      if (audioCooldown.get(userKey, now)) {
        await safeAnswerCallback(ctx, "Đang gửi âm thanh, chờ 1 chút nhé 🔊");
        return;
      }
      audioCooldown.set(userKey, true, audioCooldownMs, now);
    }

    // 2c) Stricter cooldown for AI generation callbacks, /shadow command, & voice uploads
    const textMsg = ctx.message?.text?.trim();
    const isShadowCmd = Boolean(textMsg && /^\/shadow(?:\s|$|@)/i.test(textMsg));
    const isAiTrigger =
      Boolean(ctx.message?.voice) ||
      isShadowCmd ||
      Boolean(cbData && AI_CALLBACK_REGEX.test(cbData));
    if (isAiTrigger) {
      if (aiCooldown.get(userKey, now)) {
        if (ctx.callbackQuery) {
          await safeAnswerCallback(ctx, "Moshi Moshi đang xử lý AI, đợi 2 giây nhé 🌸");
        }
        return;
      }
      aiCooldown.set(userKey, true, aiCooldownMs, now);
    }

    // 3) Per-user in-flight serialization for callbacks, voice, AND non-command text
    // Prevents concurrent text/voice turns from racing Gemini & dailyAiQuota!
    const isNonCommandText = Boolean(textMsg && !textMsg.startsWith("/"));
    const needsInFlightLock =
      Boolean(ctx.callbackQuery) || Boolean(ctx.message?.voice) || isNonCommandText || isShadowCmd;

    if (needsInFlightLock) {
      if (inFlightUsers.has(userKey)) {
        if (ctx.callbackQuery) {
          await safeAnswerCallback(ctx, "Đang xử lý lượt trước, chờ 1 giây nhé 🌸");
        }
        return;
      }
      inFlightUsers.add(userKey);
      try {
        await next();
      } finally {
        inFlightUsers.delete(userKey);
      }
      return;
    }

    await next();
  };
}
