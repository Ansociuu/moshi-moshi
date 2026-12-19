import { GrammyError, type InlineKeyboard } from "grammy";
import type { BotContext } from "./context.js";

export async function safeEditOrReplyHtml(
  ctx: BotContext,
  html: string,
  replyMarkup?: InlineKeyboard,
  preferEdit: boolean = true,
): Promise<void> {
  if (preferEdit && ctx.callbackQuery?.message) {
    try {
      await ctx.editMessageText(html, {
        parse_mode: "HTML",
        reply_markup: replyMarkup,
      });
      return;
    } catch (err) {
      if (err instanceof GrammyError && err.description.includes("message is not modified")) {
        return;
      }
      // Fallback to reply if message is too old or cannot be edited
    }
  }

  await ctx.reply(html, {
    parse_mode: "HTML",
    reply_markup: replyMarkup,
  });
}

export async function safeAnswerCallback(ctx: BotContext, text?: string): Promise<void> {
  if (!ctx.callbackQuery) return;
  try {
    await ctx.answerCallbackQuery(text ? { text } : undefined);
  } catch {
    // Ignore stale callback query timeouts
  }
}
