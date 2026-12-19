import { describe, expect, it, vi } from "vitest";
import type { BotContext } from "../src/bot/context.js";
import { createSecurityMiddleware } from "../src/bot/middleware/security.middleware.js";
import { createLogger } from "../src/lib/logger.js";

function makeCtx(params: {
  fromId?: number;
  chatType?: "private" | "group" | "supergroup";
  callbackData?: string;
}): BotContext {
  return {
    from: params.fromId ? { id: params.fromId } : undefined,
    chat: { type: params.chatType ?? "private", id: params.fromId ?? 1 },
    callbackQuery: params.callbackData ? { data: params.callbackData } : undefined,
    reply: vi.fn().mockResolvedValue({}),
    answerCallbackQuery: vi.fn().mockResolvedValue(true),
  } as unknown as BotContext;
}

describe("Telegram Security Middleware (Access Control, Rate Limit, Anti-Double-Tap)", () => {
  const logger = createLogger("silent");

  it("blocks unauthorized strangers before calling next() and throttles replies", async () => {
    const mw = createSecurityMiddleware({
      allowPublicSignup: false,
      allowedTelegramIds: new Set([BigInt(111)]),
      logger,
    });

    const next = vi.fn().mockResolvedValue(undefined);
    const stranger1 = makeCtx({ fromId: 999 });
    const stranger2 = makeCtx({ fromId: 999 });

    await mw(stranger1, next);
    await mw(stranger2, next);

    expect(next).not.toHaveBeenCalled();
    expect(stranger1.reply).toHaveBeenCalledTimes(1);
    // Second spam message from same stranger within 60s gets zero replies
    expect(stranger2.reply).not.toHaveBeenCalled();
  });

  it("allows whitelisted user in private chat and blocks group chats", async () => {
    const mw = createSecurityMiddleware({
      allowPublicSignup: false,
      allowedTelegramIds: new Set([BigInt(111)]),
      logger,
    });

    const next = vi.fn().mockResolvedValue(undefined);
    await mw(makeCtx({ fromId: 111, chatType: "group" }), next);
    expect(next).not.toHaveBeenCalled();

    await mw(makeCtx({ fromId: 111, chatType: "private" }), next);
    expect(next).toHaveBeenCalledTimes(1);
  });

  it("enforces per-user sliding window rate limit and audio cooldown", async () => {
    const mw = createSecurityMiddleware({
      allowPublicSignup: true,
      allowedTelegramIds: new Set(),
      logger,
      maxUpdatesPerWindow: 3,
      rateWindowMs: 10_000,
      audioCooldownMs: 5_000,
    });

    const next = vi.fn().mockResolvedValue(undefined);

    // First audio click passes, immediate second audio click is blocked by cooldown
    await mw(makeCtx({ fromId: 222, callbackData: "sw:aud:0" }), next);
    await mw(makeCtx({ fromId: 222, callbackData: "sw:aud:0" }), next);
    expect(next).toHaveBeenCalledTimes(1);

    // General rate limit after 3 total updates within window
    await mw(makeCtx({ fromId: 222 }), next);
    await mw(makeCtx({ fromId: 222 }), next);
    expect(next).toHaveBeenCalledTimes(2);
  });

  it("serializes concurrent double-tap callbacks for the same user", async () => {
    const mw = createSecurityMiddleware({
      allowPublicSignup: true,
      allowedTelegramIds: new Set(),
      logger,
    });

    let releaseFirst!: () => void;
    const firstLock = new Promise<void>((resolve) => {
      releaseFirst = resolve;
    });

    const next = vi.fn().mockImplementation(async () => {
      await firstLock;
    });

    const ctx1 = makeCtx({ fromId: 333, callbackData: "sw:k:0" });
    const ctx2 = makeCtx({ fromId: 333, callbackData: "sw:k:0" });

    const p1 = mw(ctx1, next);
    const p2 = mw(ctx2, next); // concurrent double-tap while p1 is still in-flight!
    await p2;

    expect(next).toHaveBeenCalledTimes(1);
    expect(ctx2.answerCallbackQuery).toHaveBeenCalledTimes(1);

    releaseFirst();
    await p1;
  });
});
