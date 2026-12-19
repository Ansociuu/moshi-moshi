import type { Bot } from "grammy";
import type { UsersService } from "../../modules/users/users.service.js";
import type { BotContext } from "../context.js";
import { homeActionKeyboard, onboardingKeyboard } from "../keyboards.js";
import {
  formatPhaseLabel,
  renderHelpMessage,
  renderRoadmapMessage,
  renderWelcomeMessage,
} from "../templates.js";
import { safeAnswerCallback, safeEditOrReplyHtml } from "../ui.js";

export function registerStartAndProgressHandlers(
  bot: Bot<BotContext>,
  deps: { usersService: UsersService },
): void {
  bot.command("start", async (ctx) => {
    if (!ctx.from) return;
    const { user } = await deps.usersService.findOrCreateByTelegram(ctx.from);
    ctx.session.mode = "ONBOARDING";

    await ctx.reply(renderWelcomeMessage(user.displayName), {
      parse_mode: "HTML",
      reply_markup: onboardingKeyboard(),
    });
  });

  bot.command("help", async (ctx) => {
    await ctx.reply(renderHelpMessage(), {
      parse_mode: "HTML",
      reply_markup: homeActionKeyboard(),
    });
  });

  bot.command("roadmap", async (ctx) => {
    if (!ctx.from) return;
    const { user } = await deps.usersService.findOrCreateByTelegram(ctx.from);
    const stats = await deps.usersService.getRoadmapStats(user.id);
    await ctx.reply(renderRoadmapMessage(stats), {
      parse_mode: "HTML",
      reply_markup: homeActionKeyboard(),
    });
  });

  bot.callbackQuery(/^ob:(N3_TO_N2_IT|N2_SPRINT|BEGINNER_N5)$/, async (ctx) => {
    await safeAnswerCallback(ctx, "Đã lưu lộ trình ✨");
    if (!ctx.from) return;

    const preset = ctx.match[1] as "N3_TO_N2_IT" | "N2_SPRINT" | "BEGINNER_N5";
    const { user } = await deps.usersService.findOrCreateByTelegram(ctx.from);
    const updated = await deps.usersService.applyMissionPreset(user.id, preset);
    ctx.session.mode = "IDLE";

    const msg = [
      `やった！<b>Đã thiết lập lộ trình cho bạn</b> ✨`,
      ``,
      `• Giai đoạn hiện tại: <b>${formatPhaseLabel(updated.learningPhase)}</b>`,
      `• Mục tiêu: <b>JLPT ${updated.targetJlpt}</b> · Romaji: <b>${updated.showRomaji ? "Bật" : "Ẩn"}</b>`,
      `• Lịch đẩy tự động: Sáng <code>${updated.dailyVocabTime}</code> · Tối <code>${updated.dailyKaiwaTime}</code> (${updated.timezone})`,
      ``,
      `Hãy thử bấm <b>⚡ Quét lỗ hổng</b> ngay bây giờ để lọc nhanh các từ quen &amp; đưa từ yếu vào FSRS nhé 🌸`,
    ].join("\n");

    await safeEditOrReplyHtml(ctx, msg, homeActionKeyboard());
  });

  bot.callbackQuery("go:roadmap", async (ctx) => {
    await safeAnswerCallback(ctx);
    if (!ctx.from) return;
    const { user } = await deps.usersService.findOrCreateByTelegram(ctx.from);
    const stats = await deps.usersService.getRoadmapStats(user.id);
    await safeEditOrReplyHtml(ctx, renderRoadmapMessage(stats), homeActionKeyboard());
  });

  bot.command("kaiwa", async (ctx) => {
    await ctx.reply(
      [
        `💬 <b>Micro-Kaiwa Voice &amp; Text (Bước 2)</b>`,
        ``,
        `Tính năng luyện nói AI (IT Nhật Bản + Đời sống, hỗ trợ tin nhắn thoại Telegram &amp; Recap Card) sẽ được kích hoạt ngay ở <b>Bước 2</b>!`,
        `Hiện tại hãy dùng /sweep, /vocab và /review để nạp sẵn vốn từ đưa vào Kaiwa nhé 🌸`,
      ].join("\n"),
      { parse_mode: "HTML", reply_markup: homeActionKeyboard() },
    );
  });

  bot.command("shadow", async (ctx) => {
    await ctx.reply(
      [
        `🎙️ <b>Shadowing 1 phút (Bước 2)</b>`,
        ``,
        `Tính năng luyện phát âm &amp; ngữ điệu theo câu công sở IT Nhật sẽ mở ở <b>Bước 2</b> cùng Gemini Voice nhé 🌸`,
      ].join("\n"),
      { parse_mode: "HTML", reply_markup: homeActionKeyboard() },
    );
  });
}
