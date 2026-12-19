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
}

const AUDIO_CALLBACK_REGEX = /^(sw:aud:\d+|vc:(aud|exa):\d+|rv:aud|kw:aud|sh:aud)$/;
const AI_CALLBACK_REGEX = /^(kw:start:[A-Z_]+|kw:pick:\d+|kw:end|sh:new)$/;

/**
 * 3-layer Telegram Bot security & stability middleware:
 * 1) Private-chat-only + Whitelist Access Control (runs BEFORE Postgres session I/O!).
 * 2) Per-user sliding-window rate limiter + stricter TTS audio cooldown.
 * 3) Per-user in-flight callback lock preventing double-tap FSRS/Sweep race conditions.
 */
export function createSecurityMiddleware(
  options: SecurityMiddlewareOptions,
): MiddlewareFn<BotContext> {
  const maxUpdates = options.maxUpdatesPerWindow ?? 20;
  const windowMs = options.rateWindowMs ?? 10_000;
  const audioCooldownMs = options.audioCooldownMs ?? 1_500;

  // Bounded caches avoid memory exhaustion even under sustained stranger spam
  const strangerReplyThrottle = new TtlLruCache<string, true>(5_000, 60_000);
  const userRateHistory = new TtlLruCache<string, number[]>(5_000, windowMs * 2);
  const audioCooldown = new TtlLruCache<string, true>(5_000, audioCooldownMs);
  const inFlightCallbacks = new Set<string>();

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

    // 2b) Stricter cooldown for audio synthesis & AI callbacks/voice turns
    const cbData = ctx.callbackQuery?.data;
    if (cbData && AUDIO_CALLBACK_REGEX.test(cbData)) {
      if (audioCooldown.get(userKey, now)) {
        await safeAnswerCallback(ctx, "Đang gửi âm thanh, chờ 1 chút nhé 🔊");
        return;
      }
      audioCooldown.set(userKey, true, audioCooldownMs, now);
    }

    // 3) Anti-double-tap / in-flight serialization for callbacks & voice messages
    const needsInFlightLock =
      Boolean(ctx.callbackQuery) ||
      Boolean(ctx.message?.voice) ||
      Boolean(cbData && AI_CALLBACK_REGEX.test(cbData));

    if (needsInFlightLock) {
      if (inFlightCallbacks.has(userKey)) {
        if (ctx.callbackQuery) {
          await safeAnswerCallback(ctx, "Đang xử lý lượt trước, chờ 1 giây nhé 🌸");
        }
        return;
      }
      inFlightCallbacks.add(userKey);
      try {
        await next();
      } finally {
        inFlightCallbacks.delete(userKey);
      }
      return;
    }

    await next();
  };
}
