import { InlineKeyboard, type Bot } from "grammy";
import type { PrismaSessionStorage } from "../../db/grammy-session.js";
import type { UsersService } from "../../modules/users/users.service.js";
import { cb } from "../callback-data.js";
import type { BotContext } from "../context.js";
import { safeAnswerCallback, safeEditOrReplyHtml } from "../ui.js";

export function registerPrivacyHandlers(
  bot: Bot<BotContext>,
  deps: {
    usersService: UsersService;
    sessionStorage: PrismaSessionStorage;
  },
): void {
  bot.command("delete_me", async (ctx) => {
    if (!ctx.from) return;

    const kb = new InlineKeyboard()
      .text("⚠️ Xác nhận xóa toàn bộ dữ liệu", cb.deleteConfirm())
      .row()
      .text("❌ Hủy, giữ lại dữ liệu", cb.deleteCancel());

    await ctx.reply(
      [
        `⚠️ <b>Xác nhận xóa tài khoản &amp; dữ liệu học tập</b>`,
        ``,
        `Thao tác này sẽ xóa vĩnh viễn toàn bộ tiến độ FSRS, lịch sử ôn tập, lịch gửi hằng ngày, từ cá nhân và session của bạn trên Moshi Moshi.`,
        `<i>Hành động này không thể hoàn tác. Bạn chắc chắn muốn tiếp tục chứ?</i>`,
      ].join("\n"),
      { parse_mode: "HTML", reply_markup: kb },
    );
  });

  bot.callbackQuery("del:cancel", async (ctx) => {
    await safeAnswerCallback(ctx, "Đã hủy xóa dữ liệu 🌸");
    await safeEditOrReplyHtml(
      ctx,
      `🌸 Đã hủy yêu cầu xóa tài khoản. Toàn bộ tiến độ học tập của bạn vẫn được giữ nguyên!`,
    );
  });

  bot.callbackQuery("del:confirm", async (ctx) => {
    if (!ctx.from) return;
    await safeAnswerCallback(ctx, "Đang xóa dữ liệu...");

    const tgId = BigInt(ctx.from.id);
    const { user } = await deps.usersService.findOrCreateByTelegram(ctx.from);
    await deps.usersService.deleteUserAccount(user.id, tgId);
    deps.sessionStorage.invalidate(`tg:${ctx.from.id}`);
    ctx.session.mode = "IDLE";
    ctx.session.sweep = undefined;
    ctx.session.vocab = undefined;
    ctx.session.review = undefined;

    await safeEditOrReplyHtml(
      ctx,
      `✅ Toàn bộ tài khoản và dữ liệu học tập của bạn đã được xóa sạch khỏi Moshi Moshi.\n\nNếu muốn bắt đầu lại bất cứ lúc nào, bạn chỉ cần gõ /start nhé 🌸`,
    );
  });
}
