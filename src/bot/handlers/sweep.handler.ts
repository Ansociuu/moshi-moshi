import type { Bot } from "grammy";
import type { AudioService } from "../../modules/audio/audio.service.js";
import type { SweepService } from "../../modules/sweep/sweep.service.js";
import type { UsersService } from "../../modules/users/users.service.js";
import type { VocabService } from "../../modules/vocab/vocab.service.js";
import type { BotContext } from "../context.js";
import { homeActionKeyboard, sweepCompleteKeyboard, sweepKeyboard } from "../keyboards.js";
import { formatPhaseLabel, renderSweepCard, renderSweepSummary } from "../templates.js";
import { safeAnswerCallback, safeEditOrReplyHtml } from "../ui.js";

export interface SweepHandlerDeps {
  usersService: UsersService;
  sweepService: SweepService;
  vocabService: VocabService;
  audioService: AudioService;
}

export function registerSweepHandlers(bot: Bot<BotContext>, deps: SweepHandlerDeps): void {
  const startSweepSession = async (ctx: BotContext, preferEdit: boolean): Promise<void> => {
    if (!ctx.from) return;
    const { user } = await deps.usersService.findOrCreateByTelegram(ctx.from);
    const batch = await deps.sweepService.getSweepBatch(
      user.id,
      user.learningPhase,
      user.dailySweepLimit,
    );

    if (batch.length === 0) {
      ctx.session.mode = "IDLE";
      ctx.session.sweep = undefined;
      await safeEditOrReplyHtml(
        ctx,
        `🎉 Bạn đã quét hết toàn bộ từ trong giai đoạn <b>${formatPhaseLabel(user.learningPhase)}</b> rồi!\n\nDùng /settings để chuyển sang giai đoạn tiếp theo hoặc /review để ôn FSRS nhé 🌸`,
        homeActionKeyboard(),
        preferEdit,
      );
      return;
    }

    ctx.session.mode = "IN_SWEEP";
    ctx.session.sweep = {
      vocabIds: batch.map((b) => b.id),
      currentIndex: 0,
      revealed: false,
      knownCount: 0,
      reviewCount: 0,
    };

    const firstId = batch[0]?.id;
    if (!firstId) return;
    const detail = await deps.vocabService.getCardDetail(firstId);
    if (!detail) return;

    await safeEditOrReplyHtml(
      ctx,
      renderSweepCard({
        detail,
        index: 0,
        total: batch.length,
        revealed: false,
        showRomaji: user.showRomaji,
        knownCount: 0,
        reviewCount: 0,
      }),
      sweepKeyboard(0, false),
      preferEdit,
    );
  };

  bot.command("sweep", async (ctx) => {
    await startSweepSession(ctx, false);
  });

  bot.callbackQuery("go:sweep", async (ctx) => {
    await safeAnswerCallback(ctx);
    await startSweepSession(ctx, true);
  });

  bot.callbackQuery("sw:stop", async (ctx) => {
    await safeAnswerCallback(ctx, "Đã tạm dừng phiên quét 🌸");
    if (!ctx.from) return;
    const { user } = await deps.usersService.findOrCreateByTelegram(ctx.from);
    const sweep = ctx.session.sweep;
    const knownCount = sweep?.knownCount ?? 0;
    const reviewCount = sweep?.reviewCount ?? 0;

    ctx.session.mode = "IDLE";
    ctx.session.sweep = undefined;

    await safeEditOrReplyHtml(
      ctx,
      renderSweepSummary(knownCount, reviewCount, user.learningPhase),
      sweepCompleteKeyboard(reviewCount),
    );
  });

  bot.callbackQuery(/^sw:(rev|k|r|aud):(\d+)$/, async (ctx) => {
    if (!ctx.from) return;
    const action = ctx.match[1] as "rev" | "k" | "r" | "aud";
    const clickedIdx = Number(ctx.match[2]);
    const sweep = ctx.session.sweep;

    if (!sweep || clickedIdx !== sweep.currentIndex) {
      await safeAnswerCallback(ctx, "Thẻ này đã cũ, gõ /sweep để mở phiên mới 🌸");
      return;
    }

    const currentVocabId = sweep.vocabIds[sweep.currentIndex];
    if (!currentVocabId) {
      await safeAnswerCallback(ctx);
      return;
    }

    const { user } = await deps.usersService.findOrCreateByTelegram(ctx.from);

    if (action === "aud") {
      await safeAnswerCallback(ctx, "Đang gửi phát âm 🔊");
      if (ctx.chat) {
        try {
          await deps.audioService.sendVocabAudio(ctx.api, ctx.chat.id, currentVocabId, "word");
        } catch {
          await ctx.reply("Moshi Moshi chưa tải được âm thanh lúc này 😅 Bạn thử lại sau chút nhé.");
        }
      }
      return;
    }

    if (action === "rev") {
      await safeAnswerCallback(ctx);
      sweep.revealed = true;
      const detail = await deps.vocabService.getCardDetail(currentVocabId);
      if (!detail) return;

      await safeEditOrReplyHtml(
        ctx,
        renderSweepCard({
          detail,
          index: sweep.currentIndex,
          total: sweep.vocabIds.length,
          revealed: true,
          showRomaji: user.showRomaji,
          knownCount: sweep.knownCount,
          reviewCount: sweep.reviewCount,
        }),
        sweepKeyboard(sweep.currentIndex, true),
      );
      return;
    }

    // Record KNOWN or REVIEW decision
    const decision = action === "k" ? "KNOWN" : "REVIEW";
    await deps.sweepService.recordDecision(user.id, currentVocabId, decision);
    await safeAnswerCallback(
      ctx,
      decision === "KNOWN" ? "✅ Đánh dấu biết chắc" : "📌 Đã thêm vào FSRS",
    );

    if (decision === "KNOWN") {
      sweep.knownCount += 1;
    } else {
      sweep.reviewCount += 1;
    }

    const nextIdx = sweep.currentIndex + 1;
    if (nextIdx >= sweep.vocabIds.length) {
      const { knownCount, reviewCount } = sweep;
      ctx.session.mode = "IDLE";
      ctx.session.sweep = undefined;
      await safeEditOrReplyHtml(
        ctx,
        renderSweepSummary(knownCount, reviewCount, user.learningPhase),
        sweepCompleteKeyboard(reviewCount),
      );
      return;
    }

    sweep.currentIndex = nextIdx;
    sweep.revealed = false;
    const nextVocabId = sweep.vocabIds[nextIdx];
    if (!nextVocabId) return;
    const detail = await deps.vocabService.getCardDetail(nextVocabId);
    if (!detail) return;

    await safeEditOrReplyHtml(
      ctx,
      renderSweepCard({
        detail,
        index: nextIdx,
        total: sweep.vocabIds.length,
        revealed: false,
        showRomaji: user.showRomaji,
        knownCount: sweep.knownCount,
        reviewCount: sweep.reviewCount,
      }),
      sweepKeyboard(nextIdx, false),
    );
  });
}
