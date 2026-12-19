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

    const vocabIds = batch.map((b) => b.id);
    // Single batched query prefetches all cards + Kanji breakdowns for the entire Sweep session
    await deps.vocabService.prefetchCards(vocabIds);

    ctx.session.mode = "IN_SWEEP";
    ctx.session.sweep = {
      vocabIds,
      currentIndex: 0,
      revealed: false,
      knownCount: 0,
      reviewCount: 0,
    };

    const firstId = vocabIds[0];
    if (!firstId) return;
    const detail = await deps.vocabService.getCardDetail(firstId, {
      userId: user.id,
      includeWordFamily: false,
    });
    if (!detail) return;

    await safeEditOrReplyHtml(
      ctx,
      renderSweepCard({
        detail,
        index: 0,
        total: vocabIds.length,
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
    await Promise.all([safeAnswerCallback(ctx), startSweepSession(ctx, true)]);
  });

  bot.callbackQuery("sw:stop", async (ctx) => {
    if (!ctx.from) return;
    const [{ user }] = await Promise.all([
      deps.usersService.findOrCreateByTelegram(ctx.from),
      safeAnswerCallback(ctx, "Đã tạm dừng phiên quét 🌸"),
    ]);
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
          await deps.audioService.sendVocabAudio(
            ctx.api,
            ctx.chat.id,
            currentVocabId,
            "word",
            user.id,
          );
        } catch {
          await ctx.reply("Moshi Moshi chưa tải được âm thanh lúc này 😅 Bạn thử lại sau chút nhé.");
        }
      }
      return;
    }

    if (action === "rev") {
      sweep.revealed = true;
      const [detail] = await Promise.all([
        deps.vocabService.getCardDetail(currentVocabId, {
          userId: user.id,
          includeWordFamily: false,
        }),
        safeAnswerCallback(ctx),
      ]);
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

    // Record KNOWN or REVIEW decision concurrently with instant Telegram callback acknowledgement
    const decision = action === "k" ? "KNOWN" : "REVIEW";
    const nextIdx = sweep.currentIndex + 1;
    const nextVocabId = nextIdx < sweep.vocabIds.length ? sweep.vocabIds[nextIdx] : undefined;

    const [, detail] = await Promise.all([
      deps.sweepService.recordDecision(user.id, currentVocabId, decision),
      nextVocabId
        ? deps.vocabService.getCardDetail(nextVocabId, {
            userId: user.id,
            includeWordFamily: false,
          })
        : Promise.resolve(null),
      safeAnswerCallback(
        ctx,
        decision === "KNOWN" ? "✅ Đánh dấu biết chắc" : "📌 Đã thêm vào FSRS",
      ),
    ]);

    if (decision === "KNOWN") {
      sweep.knownCount += 1;
    } else {
      sweep.reviewCount += 1;
    }

    if (nextIdx >= sweep.vocabIds.length || !detail) {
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
