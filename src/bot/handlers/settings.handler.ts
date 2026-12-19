import { KaiwaTrack, LearningPhase } from "@prisma/client";
import type { Bot } from "grammy";
import type { UsersService } from "../../modules/users/users.service.js";
import type { BotContext } from "../context.js";
import { settingsKeyboard } from "../keyboards.js";
import { renderSettingsMessage } from "../templates.js";
import { safeAnswerCallback, safeEditOrReplyHtml } from "../ui.js";

const VALID_PHASES = new Set<string>(Object.values(LearningPhase));
const VALID_TRACKS = new Set<string>(Object.values(KaiwaTrack));

export function registerSettingsHandlers(
  bot: Bot<BotContext>,
  deps: { usersService: UsersService },
): void {
  bot.command("settings", async (ctx) => {
    if (!ctx.from) return;
    const { user } = await deps.usersService.findOrCreateByTelegram(ctx.from);
    await ctx.reply(renderSettingsMessage(user), {
      parse_mode: "HTML",
      reply_markup: settingsKeyboard(user),
    });
  });

  bot.callbackQuery("go:settings", async (ctx) => {
    await safeAnswerCallback(ctx);
    if (!ctx.from) return;
    const { user } = await deps.usersService.findOrCreateByTelegram(ctx.from);
    await safeEditOrReplyHtml(ctx, renderSettingsMessage(user), settingsKeyboard(user));
  });

  bot.callbackQuery(/^st:phase:([A-Z0-9_]+)$/, async (ctx) => {
    if (!ctx.from) return;
    const phase = ctx.match[1] ?? "";
    if (!VALID_PHASES.has(phase)) {
      await safeAnswerCallback(ctx);
      return;
    }
    const { user } = await deps.usersService.findOrCreateByTelegram(ctx.from);
    const updated = await deps.usersService.updatePreferences(user.id, {
      learningPhase: phase as LearningPhase,
    });
    await safeAnswerCallback(ctx, "Đã đổi giai đoạn ✨");
    await safeEditOrReplyHtml(ctx, renderSettingsMessage(updated), settingsKeyboard(updated));
  });

  bot.callbackQuery(/^st:romaji:([01])$/, async (ctx) => {
    if (!ctx.from) return;
    const enabled = ctx.match[1] === "1";
    const { user } = await deps.usersService.findOrCreateByTelegram(ctx.from);
    const updated = await deps.usersService.updatePreferences(user.id, { showRomaji: enabled });
    await safeAnswerCallback(ctx, enabled ? "Đã bật Romaji" : "Đã ẩn Romaji");
    await safeEditOrReplyHtml(ctx, renderSettingsMessage(updated), settingsKeyboard(updated));
  });

  bot.callbackQuery(/^st:cap:(\d+)$/, async (ctx) => {
    if (!ctx.from) return;
    const cap = Number(ctx.match[1]);
    if (!Number.isInteger(cap) || cap < 5 || cap > 50) {
      await safeAnswerCallback(ctx);
      return;
    }
    const { user } = await deps.usersService.findOrCreateByTelegram(ctx.from);
    const updated = await deps.usersService.updatePreferences(user.id, { dailyReviewCap: cap });
    await safeAnswerCallback(ctx, `Đã đặt cap ôn: ${cap} thẻ`);
    await safeEditOrReplyHtml(ctx, renderSettingsMessage(updated), settingsKeyboard(updated));
  });

  bot.callbackQuery(/^st:new:(\d+)$/, async (ctx) => {
    if (!ctx.from) return;
    const limit = Number(ctx.match[1]);
    if (!Number.isInteger(limit) || limit < 3 || limit > 30) {
      await safeAnswerCallback(ctx);
      return;
    }
    const { user } = await deps.usersService.findOrCreateByTelegram(ctx.from);
    const updated = await deps.usersService.updatePreferences(user.id, { dailyNewLimit: limit });
    await safeAnswerCallback(ctx, `Đã đặt ${limit} từ mới/ngày`);
    await safeEditOrReplyHtml(ctx, renderSettingsMessage(updated), settingsKeyboard(updated));
  });

  bot.callbackQuery(/^st:track:([A-Z_]+)$/, async (ctx) => {
    if (!ctx.from) return;
    const track = ctx.match[1] ?? "";
    if (!VALID_TRACKS.has(track)) {
      await safeAnswerCallback(ctx);
      return;
    }
    const { user } = await deps.usersService.findOrCreateByTelegram(ctx.from);
    const updated = await deps.usersService.updatePreferences(user.id, {
      preferredKaiwaTrack: track as KaiwaTrack,
    });
    await safeAnswerCallback(ctx, "Đã cập nhật chủ đề Kaiwa ✨");
    await safeEditOrReplyHtml(ctx, renderSettingsMessage(updated), settingsKeyboard(updated));
  });

  bot.callbackQuery(/^st:hidekw:([01])$/, async (ctx) => {
    if (!ctx.from) return;
    const hide = ctx.match[1] === "1";
    const { user } = await deps.usersService.findOrCreateByTelegram(ctx.from);
    const updated = await deps.usersService.updatePreferences(user.id, {
      hideKaiwaTextFirst: hide,
    });
    await safeAnswerCallback(ctx, hide ? "Đã bật chế độ nghe trước 🎧" : "Đã tắt ẩn chữ Kaiwa");
    await safeEditOrReplyHtml(ctx, renderSettingsMessage(updated), settingsKeyboard(updated));
  });
}
