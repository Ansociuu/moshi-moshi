import { ReviewRating } from "@prisma/client";
import type { Bot } from "grammy";
import type { AudioService } from "../../modules/audio/audio.service.js";
import type { SrsService } from "../../modules/srs/srs.service.js";
import type { UsersService } from "../../modules/users/users.service.js";
import type { VocabService } from "../../modules/vocab/vocab.service.js";
import { parseReviewRatingCode } from "../callback-data.js";
import type { BotContext } from "../context.js";
import {
  homeActionKeyboard,
  reviewBackKeyboard,
  reviewCompleteKeyboard,
  reviewFrontKeyboard,
} from "../keyboards.js";
import { renderReviewBack, renderReviewFront, renderReviewSummary } from "../templates.js";
import { safeAnswerCallback, safeEditOrReplyHtml } from "../ui.js";

export interface ReviewHandlerDeps {
  usersService: UsersService;
  srsService: SrsService;
  vocabService: VocabService;
  audioService: AudioService;
}

export function registerReviewHandlers(bot: Bot<BotContext>, deps: ReviewHandlerDeps): void {
  const startReviewSession = async (ctx: BotContext, preferEdit: boolean): Promise<void> => {
    if (!ctx.from) return;
    const { user } = await deps.usersService.findOrCreateByTelegram(ctx.from);
    const batch = await deps.srsService.getDueReviewBatch(user.id, user.dailyReviewCap);

    if (batch.items.length === 0) {
      ctx.session.mode = "IDLE";
      ctx.session.review = undefined;
      await safeEditOrReplyHtml(
        ctx,
        `🌸 Hiện chưa có thẻ nào đến hạn ôn tập FSRS!\n\nBạn có thể bấm <b>⚡ Quét lỗ hổng</b> hoặc <b>📘 Học từ mới</b> để nạp thêm từ vào sổ ôn nhé.`,
        homeActionKeyboard(),
        preferEdit,
      );
      return;
    }

    ctx.session.mode = "IN_REVIEW";
    ctx.session.review = {
      items: batch.items,
      currentIndex: 0,
      revealed: false,
      cardShownAtMs: Date.now(),
      completedCount: 0,
      againCount: 0,
      totalDueAtStart: batch.totalDue,
    };

    const firstItem = batch.items[0];
    if (!firstItem) return;
    const detail = await deps.vocabService.getCardDetail(firstItem.vocabularyId);
    if (!detail) return;

    await safeEditOrReplyHtml(
      ctx,
      renderReviewFront({
        detail,
        quizType: firstItem.quizType,
        index: 0,
        total: batch.items.length,
      }),
      reviewFrontKeyboard(),
      preferEdit,
    );
  };

  bot.command("review", async (ctx) => {
    await startReviewSession(ctx, false);
  });

  bot.callbackQuery("go:review", async (ctx) => {
    await safeAnswerCallback(ctx);
    await startReviewSession(ctx, true);
  });

  bot.callbackQuery("rv:more", async (ctx) => {
    await safeAnswerCallback(ctx, "Mở thêm lượt ôn nhẹ 🌸");
    await startReviewSession(ctx, true);
  });

  bot.callbackQuery("rv:aud", async (ctx) => {
    const state = ctx.session.review;
    const current = state?.items[state.currentIndex];
    if (!current || !ctx.chat) {
      await safeAnswerCallback(ctx, "Phiên ôn đã hết hạn, gõ /review nhé 🌸");
      return;
    }
    await safeAnswerCallback(ctx, "Đang gửi phát âm 🔊");
    try {
      await deps.audioService.sendVocabAudio(ctx.api, ctx.chat.id, current.vocabularyId, "word");
    } catch {
      await ctx.reply("Moshi Moshi chưa tải được âm thanh lúc này 😅 Bạn thử lại sau chút nhé.");
    }
  });

  bot.callbackQuery("rv:show", async (ctx) => {
    if (!ctx.from) return;
    const state = ctx.session.review;
    const current = state?.items[state.currentIndex];
    if (!state || !current) {
      await safeAnswerCallback(ctx, "Phiên ôn đã cũ 🌸 Gõ /review để mở phiên mới nhé.");
      return;
    }

    await safeAnswerCallback(ctx);
    const { user } = await deps.usersService.findOrCreateByTelegram(ctx.from);
    const [detail, reviewInfo] = await Promise.all([
      deps.vocabService.getCardDetail(current.vocabularyId),
      deps.srsService.getUserVocabForReview(user.id, current.userVocabularyId),
    ]);

    if (!detail || !reviewInfo) return;
    state.revealed = true;

    await safeEditOrReplyHtml(
      ctx,
      renderReviewBack({
        detail,
        index: state.currentIndex,
        total: state.items.length,
        showRomaji: user.showRomaji,
      }),
      reviewBackKeyboard(reviewInfo.preview),
    );
  });

  bot.callbackQuery(/^rv:rate:([1-4])$/, async (ctx) => {
    if (!ctx.from) return;
    const state = ctx.session.review;
    const current = state?.items[state.currentIndex];
    if (!state || !current) {
      await safeAnswerCallback(ctx, "Phiên ôn đã cũ 🌸 Gõ /review để mở phiên mới nhé.");
      return;
    }

    const rating = parseReviewRatingCode(ctx.match[1] ?? "");
    if (!rating) {
      await safeAnswerCallback(ctx);
      return;
    }

    const { user } = await deps.usersService.findOrCreateByTelegram(ctx.from);
    const responseTimeMs = Math.max(0, Date.now() - state.cardShownAtMs);

    await deps.srsService.submitReview({
      userId: user.id,
      userVocabularyId: current.userVocabularyId,
      rating,
      quizType: current.quizType,
      responseTimeMs,
    });

    state.completedCount += 1;
    if (rating === ReviewRating.AGAIN) {
      state.againCount += 1;
    }

    await safeAnswerCallback(
      ctx,
      rating === ReviewRating.AGAIN ? "Không sao, mình sẽ gặp lại sớm 🌸" : "Đã ghi nhận FSRS ✨",
    );

    const nextIdx = state.currentIndex + 1;
    if (nextIdx >= state.items.length) {
      const { completedCount, againCount } = state;
      ctx.session.mode = "IDLE";
      ctx.session.review = undefined;

      const remaining = await deps.srsService.getDueReviewBatch(user.id, 1);
      await safeEditOrReplyHtml(
        ctx,
        renderReviewSummary({
          completedCount,
          againCount,
          remainingDue: remaining.totalDue,
        }),
        reviewCompleteKeyboard(remaining.totalDue),
      );
      return;
    }

    state.currentIndex = nextIdx;
    state.revealed = false;
    state.cardShownAtMs = Date.now();

    const nextItem = state.items[nextIdx];
    if (!nextItem) return;
    const detail = await deps.vocabService.getCardDetail(nextItem.vocabularyId);
    if (!detail) return;

    await safeEditOrReplyHtml(
      ctx,
      renderReviewFront({
        detail,
        quizType: nextItem.quizType,
        index: nextIdx,
        total: state.items.length,
      }),
      reviewFrontKeyboard(),
    );
  });
}
