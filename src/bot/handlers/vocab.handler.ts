import type { Bot } from "grammy";
import type { AudioService } from "../../modules/audio/audio.service.js";
import type { UsersService } from "../../modules/users/users.service.js";
import type { VocabService } from "../../modules/vocab/vocab.service.js";
import type { BotContext } from "../context.js";
import { homeActionKeyboard, vocabDeckKeyboard } from "../keyboards.js";
import { formatPhaseLabel, renderVocabCard, renderVocabComplete } from "../templates.js";
import { safeAnswerCallback, safeEditOrReplyHtml } from "../ui.js";

export interface VocabHandlerDeps {
  usersService: UsersService;
  vocabService: VocabService;
  audioService: AudioService;
}

export function registerVocabHandlers(bot: Bot<BotContext>, deps: VocabHandlerDeps): void {
  const startVocabDeck = async (ctx: BotContext, preferEdit: boolean): Promise<void> => {
    if (!ctx.from) return;
    const { user } = await deps.usersService.findOrCreateByTelegram(ctx.from);
    const words = await deps.vocabService.selectNewVocabForUser(
      user.id,
      user.learningPhase,
      user.dailyNewLimit,
    );

    if (words.length === 0) {
      ctx.session.mode = "IDLE";
      ctx.session.vocab = undefined;
      await safeEditOrReplyHtml(
        ctx,
        `🎉 Bạn đã học hết từ mới trong giai đoạn <b>${formatPhaseLabel(user.learningPhase)}</b> rồi!\n\nDùng /review để ôn FSRS hoặc /settings để chuyển sang giai đoạn tiếp theo nhé 🌸`,
        homeActionKeyboard(),
        preferEdit,
      );
      return;
    }

    ctx.session.mode = "IN_VOCAB";
    ctx.session.vocab = {
      vocabIds: words.map((w) => w.id),
      currentIndex: 0,
      skippedCount: 0,
    };

    const firstId = words[0]?.id;
    if (!firstId) return;
    await deps.vocabService.ensureEnrolledForLearning(user.id, firstId);
    const detail = await deps.vocabService.getCardDetail(firstId);
    if (!detail) return;

    await safeEditOrReplyHtml(
      ctx,
      renderVocabCard({
        detail,
        index: 0,
        total: words.length,
        showRomaji: user.showRomaji,
      }),
      vocabDeckKeyboard(0, words.length, Boolean(detail.vocab.exampleJp)),
      preferEdit,
    );
  };

  bot.command("vocab", async (ctx) => {
    await startVocabDeck(ctx, false);
  });

  bot.callbackQuery("go:vocab", async (ctx) => {
    await safeAnswerCallback(ctx);
    await startVocabDeck(ctx, true);
  });

  bot.callbackQuery("vc:done", async (ctx) => {
    await safeAnswerCallback(ctx, "Hoàn thành bài từ mới ✨");
    const state = ctx.session.vocab;
    const total = state?.vocabIds.length ?? 0;
    const skipped = state?.skippedCount ?? 0;

    ctx.session.mode = "IDLE";
    ctx.session.vocab = undefined;

    await safeEditOrReplyHtml(ctx, renderVocabComplete(total, skipped), homeActionKeyboard());
  });

  bot.callbackQuery(/^vc:(prev|next|skip|aud|exa):(\d+)$/, async (ctx) => {
    if (!ctx.from) return;
    const action = ctx.match[1] as "prev" | "next" | "skip" | "aud" | "exa";
    const clickedIdx = Number(ctx.match[2]);
    const state = ctx.session.vocab;

    if (!state || clickedIdx !== state.currentIndex) {
      await safeAnswerCallback(ctx, "Phiên thẻ này đã cũ 🌸 Gõ /vocab để mở bộ mới nhé.");
      return;
    }

    const currentVocabId = state.vocabIds[state.currentIndex];
    if (!currentVocabId) {
      await safeAnswerCallback(ctx);
      return;
    }

    const { user } = await deps.usersService.findOrCreateByTelegram(ctx.from);

    if (action === "aud" || action === "exa") {
      await safeAnswerCallback(ctx, "Đang gửi phát âm 🔊");
      if (ctx.chat) {
        try {
          await deps.audioService.sendVocabAudio(
            ctx.api,
            ctx.chat.id,
            currentVocabId,
            action === "aud" ? "word" : "example",
          );
        } catch {
          await ctx.reply("Moshi Moshi chưa tải được âm thanh lúc này 😅 Bạn thử lại sau chút nhé.");
        }
      }
      return;
    }

    let targetIndex = state.currentIndex;
    if (action === "skip") {
      await deps.vocabService.markKnownSkip(user.id, currentVocabId);
      state.skippedCount += 1;
      await safeAnswerCallback(ctx, "✅ Đã đánh dấu biết chắc");
      targetIndex = state.currentIndex + 1;
    } else if (action === "next") {
      await safeAnswerCallback(ctx);
      targetIndex = state.currentIndex + 1;
    } else if (action === "prev") {
      await safeAnswerCallback(ctx);
      targetIndex = Math.max(0, state.currentIndex - 1);
    }

    if (targetIndex >= state.vocabIds.length) {
      const total = state.vocabIds.length;
      const skipped = state.skippedCount;
      ctx.session.mode = "IDLE";
      ctx.session.vocab = undefined;
      await safeEditOrReplyHtml(ctx, renderVocabComplete(total, skipped), homeActionKeyboard());
      return;
    }

    state.currentIndex = targetIndex;
    const nextVocabId = state.vocabIds[targetIndex];
    if (!nextVocabId) return;

    await deps.vocabService.ensureEnrolledForLearning(user.id, nextVocabId);
    const detail = await deps.vocabService.getCardDetail(nextVocabId);
    if (!detail) return;

    await safeEditOrReplyHtml(
      ctx,
      renderVocabCard({
        detail,
        index: targetIndex,
        total: state.vocabIds.length,
        showRomaji: user.showRomaji,
      }),
      vocabDeckKeyboard(targetIndex, state.vocabIds.length, Boolean(detail.vocab.exampleJp)),
    );
  });
}
