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

    const vocabIds = words.map((w) => w.id);
    const firstId = vocabIds[0];
    if (!firstId) return;

    await Promise.all([
      deps.vocabService.prefetchCards(vocabIds),
      deps.vocabService.ensureEnrolledForLearning(user.id, firstId),
    ]);

    ctx.session.mode = "IN_VOCAB";
    ctx.session.vocab = {
      vocabIds,
      currentIndex: 0,
      skippedCount: 0,
    };

    const detail = await deps.vocabService.getCardDetail(firstId, {
      userId: user.id,
      includeWordFamily: true,
    });
    if (!detail) return;

    await safeEditOrReplyHtml(
      ctx,
      renderVocabCard({
        detail,
        index: 0,
        total: vocabIds.length,
        showRomaji: user.showRomaji,
      }),
      vocabDeckKeyboard(0, vocabIds.length, Boolean(detail.vocab.exampleJp)),
      preferEdit,
    );
  };

  bot.command("vocab", async (ctx) => {
    await startVocabDeck(ctx, false);
  });

  bot.callbackQuery("go:vocab", async (ctx) => {
    await Promise.all([safeAnswerCallback(ctx), startVocabDeck(ctx, true)]);
  });

  bot.callbackQuery("vc:done", async (ctx) => {
    const state = ctx.session.vocab;
    const total = state?.vocabIds.length ?? 0;
    const skipped = state?.skippedCount ?? 0;

    ctx.session.mode = "IDLE";
    ctx.session.vocab = undefined;

    await Promise.all([
      safeAnswerCallback(ctx, "Hoàn thành bài từ mới ✨"),
      safeEditOrReplyHtml(ctx, renderVocabComplete(total, skipped), homeActionKeyboard()),
    ]);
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
            user.id,
          );
        } catch {
          await ctx.reply("Moshi Moshi chưa tải được âm thanh lúc này 😅 Bạn thử lại sau chút nhé.");
        }
      }
      return;
    }

    let targetIndex = state.currentIndex;
    let ackText: string | undefined;

    if (action === "skip") {
      state.skippedCount += 1;
      targetIndex = state.currentIndex + 1;
      ackText = "✅ Đã đánh dấu biết chắc";
    } else if (action === "next") {
      targetIndex = state.currentIndex + 1;
    } else if (action === "prev") {
      targetIndex = Math.max(0, state.currentIndex - 1);
    }

    if (targetIndex >= state.vocabIds.length) {
      const total = state.vocabIds.length;
      const skipped = state.skippedCount;
      ctx.session.mode = "IDLE";
      ctx.session.vocab = undefined;

      await Promise.all([
        action === "skip" ? deps.vocabService.markKnownSkip(user.id, currentVocabId) : Promise.resolve(),
        safeAnswerCallback(ctx, ackText),
        safeEditOrReplyHtml(ctx, renderVocabComplete(total, skipped), homeActionKeyboard()),
      ]);
      return;
    }

    state.currentIndex = targetIndex;
    const nextVocabId = state.vocabIds[targetIndex];
    if (!nextVocabId) return;

    const [, , detail] = await Promise.all([
      action === "skip" ? deps.vocabService.markKnownSkip(user.id, currentVocabId) : Promise.resolve(),
      deps.vocabService.ensureEnrolledForLearning(user.id, nextVocabId),
      deps.vocabService.getCardDetail(nextVocabId, {
        userId: user.id,
        includeWordFamily: true,
      }),
      safeAnswerCallback(ctx, ackText),
    ]);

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
