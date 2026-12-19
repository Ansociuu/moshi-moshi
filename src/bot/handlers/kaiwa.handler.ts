import { KaiwaTrack, TurnInputType } from "@prisma/client";
import type { Bot } from "grammy";
import { escapeHtml } from "../../lib/html.js";
import type { AppLogger } from "../../lib/logger.js";
import { downloadTelegramVoice } from "../../lib/telegram-file.js";
import { AiQuotaExceededError } from "../../modules/ai/ai-quota.service.js";
import type { VoiceAudioInput } from "../../modules/ai/ai.provider.js";
import { AiRateLimitedError } from "../../modules/ai/gemini.provider.js";
import type { AudioService } from "../../modules/audio/audio.service.js";
import type { KaiwaService } from "../../modules/kaiwa/kaiwa.service.js";
import type { UsersService } from "../../modules/users/users.service.js";
import type { BotContext } from "../context.js";
import {
  homeActionKeyboard,
  kaiwaGuidedChoicesKeyboard,
  kaiwaRecapKeyboard,
  kaiwaTrackPickerKeyboard,
  kaiwaTurnKeyboard,
  shadowingKeyboard,
} from "../keyboards.js";
import {
  renderKaiwaGuidedChoicesMessage,
  renderKaiwaHintsMessage,
  renderKaiwaOpeningCard,
  renderKaiwaRecapCard,
  renderKaiwaTrackPicker,
  renderKaiwaTurnCard,
  renderShadowingCard,
  renderShadowingResultCard,
} from "../templates.js";
import { safeAnswerCallback, safeEditOrReplyHtml } from "../ui.js";

export interface KaiwaHandlerDeps {
  botToken: string;
  usersService: UsersService;
  kaiwaService?: KaiwaService;
  audioService: AudioService;
  logger: AppLogger;
}

const VALID_KAIWA_TRACKS = new Set<string>(Object.values(KaiwaTrack));
const MAX_KAIWA_VOICE_SECONDS = 60;
const MAX_SHADOW_VOICE_SECONDS = 30;

export function registerKaiwaHandlers(bot: Bot<BotContext>, deps: KaiwaHandlerDeps): void {
  const ensureAiReady = async (ctx: BotContext): Promise<KaiwaService | null> => {
    if (deps.kaiwaService) return deps.kaiwaService;
    await ctx.reply(
      "🔑 Tính năng AI Kaiwa / Shadowing cần biến <code>GEMINI_API_KEY</code> trong <code>.env</code> để hoạt động.",
      { parse_mode: "HTML", reply_markup: homeActionKeyboard() },
    );
    return null;
  };

  const handleAiError = async (ctx: BotContext, err: unknown): Promise<void> => {
    if (err instanceof AiQuotaExceededError) {
      await ctx.reply(
        `Hôm nay bạn đã dùng hết <b>${err.used}/${err.limit}</b> lượt AI rồi 🌸 Để tiết kiệm và giữ sức, mình chuyển sang ôn thẻ FSRS hoặc quét lỗ hổng nhé!`,
        { parse_mode: "HTML", reply_markup: homeActionKeyboard() },
      );
      return;
    }

    if (err instanceof AiRateLimitedError) {
      deps.logger.warn("Gemini API rate limit hit (429) even after retry");
      await ctx.reply(
        "Gemini đang hơi bận một chút (giới hạn tốc độ Free Tier) 😅 Bạn đợi khoảng 10 giây rồi gửi lại câu vừa rồi nhé 🌸",
      );
      return;
    }

    deps.logger.error({ err }, "Kaiwa/Shadowing AI operation failed");
    await ctx.reply(
      "Moshi Moshi vừa bị gián đoạn khi gọi AI 😅 Bạn thử gửi lại câu vừa rồi hoặc bấm /kaiwa để thử lại nhé!",
      { reply_markup: homeActionKeyboard() },
    );
  };

  const launchKaiwaTrack = async (
    ctx: BotContext,
    track: KaiwaTrack,
    preferEdit: boolean,
  ): Promise<void> => {
    if (!ctx.from || !ctx.chat) return;
    const kaiwaService = await ensureAiReady(ctx);
    if (!kaiwaService) return;

    void ctx.api.sendChatAction(ctx.chat.id, "typing").catch(() => {});

    try {
      const { user } = await deps.usersService.findOrCreateByTelegram(ctx.from);
      const started = await kaiwaService.startKaiwaSession(user, { track });

      ctx.session.mode = "IN_KAIWA";
      ctx.session.kaiwa = {
        sessionId: started.sessionId,
        jlptLevel: started.jlptLevel,
        scenarioTitle: started.opening.scenarioTitle,
        currentTurn: 0,
        maxTurns: started.maxTurns,
        lastBotReplyJp: started.opening.openingJp,
        lastBotReplyVi: started.opening.openingVi,
        lastHints: started.opening.hints,
        lastGuidedChoices: started.opening.guidedChoices,
        textHidden: user.hideKaiwaTextFirst,
        saveablePhrases: [],
        savedPhraseIndexes: [],
      };

      const html = renderKaiwaOpeningCard({
        opening: started.opening,
        targetWords: started.targetWords,
        maxTurns: started.maxTurns,
        hideText: user.hideKaiwaTextFirst,
      });

      await safeEditOrReplyHtml(
        ctx,
        html,
        kaiwaTurnKeyboard(user.hideKaiwaTextFirst),
        preferEdit,
      );

      // Speak the opening line aloud via Edge TTS (independent of text reply so errors never break UX)
      try {
        const audioFileId = await deps.audioService.sendAdhocSpeech(
          ctx.api,
          ctx.chat.id,
          started.opening.openingJp,
          `Kaiwa: ${started.opening.scenarioTitle}`,
        );
        if (ctx.session.kaiwa) {
          ctx.session.kaiwa.lastBotAudioFileId = audioFileId;
        }
      } catch (ttsErr) {
        deps.logger.warn({ err: ttsErr }, "Edge TTS failed for Kaiwa opening");
      }
    } catch (err) {
      await handleAiError(ctx, err);
    }
  };

  const launchShadowing = async (ctx: BotContext, preferEdit: boolean): Promise<void> => {
    if (!ctx.from || !ctx.chat) return;
    const kaiwaService = await ensureAiReady(ctx);
    if (!kaiwaService) return;

    void ctx.api.sendChatAction(ctx.chat.id, "typing").catch(() => {});

    try {
      const { user } = await deps.usersService.findOrCreateByTelegram(ctx.from);
      const prompt = await kaiwaService.startShadowing(user);

      ctx.session.mode = "IN_SHADOWING";
      ctx.session.shadowing = {
        sentenceJp: prompt.sentenceJp,
        sentenceReading: prompt.sentenceReading,
        sentenceVi: prompt.sentenceVi,
        contextVi: prompt.contextVi,
        pronunciationTipVi: prompt.pronunciationTipVi,
        attempts: 0,
      };

      await safeEditOrReplyHtml(ctx, renderShadowingCard(prompt), shadowingKeyboard(), preferEdit);

      try {
        const fileId = await deps.audioService.sendAdhocSpeech(
          ctx.api,
          ctx.chat.id,
          prompt.sentenceJp,
          "Shadowing mẫu",
        );
        if (ctx.session.shadowing) {
          ctx.session.shadowing.audioFileId = fileId;
        }
      } catch (ttsErr) {
        deps.logger.warn({ err: ttsErr }, "Edge TTS failed for Shadowing prompt");
      }
    } catch (err) {
      await handleAiError(ctx, err);
    }
  };

  const processKaiwaReply = async (
    ctx: BotContext,
    input: {
      inputType: TurnInputType;
      text?: string;
      voice?: VoiceAudioInput;
      userAudioFileId?: string;
    },
  ): Promise<void> => {
    if (!ctx.from || !ctx.chat) return;
    const kaiwaService = await ensureAiReady(ctx);
    if (!kaiwaService) return;

    const state = ctx.session.kaiwa;
    if (!state) {
      await ctx.reply("Phiên Kaiwa này đã kết thúc rồi 🌸 Gõ /kaiwa để bắt đầu buổi mới nhé!", {
        reply_markup: homeActionKeyboard(),
      });
      return;
    }

    void ctx.api.sendChatAction(ctx.chat.id, "typing").catch(() => {});

    try {
      const { user } = await deps.usersService.findOrCreateByTelegram(ctx.from);
      const result = await kaiwaService.processUserTurn(user, state.sessionId, input);

      const hideNextText = user.hideKaiwaTextFirst && !result.completed;
      state.currentTurn = result.turnNumber;
      state.lastBotReplyJp = result.turnOutput.botReplyJp;
      state.lastBotReplyVi = result.turnOutput.botReplyVi;
      state.lastBotAudioFileId = undefined;
      state.lastHints = result.turnOutput.hints;
      state.lastGuidedChoices = result.turnOutput.guidedChoices;
      state.textHidden = hideNextText;

      const turnHtml = renderKaiwaTurnCard({
        scenarioTitle: state.scenarioTitle,
        turnNumber: result.turnNumber,
        maxTurns: result.maxTurns,
        output: result.turnOutput,
        newlyUsedWords: result.newlyUsedWords,
        wasVoice: input.inputType === TurnInputType.VOICE,
        hideText: hideNextText,
        completed: result.completed,
      });

      await ctx.reply(turnHtml, {
        parse_mode: "HTML",
        reply_markup: result.completed ? undefined : kaiwaTurnKeyboard(hideNextText),
      });

      const chatId = ctx.chat.id;
      const speakReply = async (): Promise<void> => {
        try {
          const audioFileId = await deps.audioService.sendAdhocSpeech(
            ctx.api,
            chatId,
            result.turnOutput.botReplyJp,
            `Kaiwa lượt ${result.turnNumber}`,
          );
          if (ctx.session.kaiwa) {
            ctx.session.kaiwa.lastBotAudioFileId = audioFileId;
          }
        } catch (ttsErr) {
          deps.logger.warn({ err: ttsErr }, "Edge TTS failed for Kaiwa reply");
        }
      };

      if (result.completed) {
        // Run Edge TTS and Gemini Recap generation concurrently so Turn 4 feels 2x faster!
        const [, recap] = await Promise.all([
          speakReply(),
          kaiwaService.completeSession(user, state.sessionId),
        ]);
        ctx.session.mode = "IDLE";
        state.saveablePhrases = recap.saveablePhrases;
        state.savedPhraseIndexes = [];

        await ctx.reply(renderKaiwaRecapCard(recap), {
          parse_mode: "HTML",
          reply_markup: kaiwaRecapKeyboard(recap.saveablePhrases, []),
        });
      } else {
        await speakReply();
      }
    } catch (err) {
      await handleAiError(ctx, err);
    }
  };

  // --- Commands ---
  bot.command("kaiwa", async (ctx) => {
    if (!ctx.from) return;
    if (!(await ensureAiReady(ctx))) return;
    const { user } = await deps.usersService.findOrCreateByTelegram(ctx.from);
    await ctx.reply(renderKaiwaTrackPicker(user.preferredKaiwaTrack), {
      parse_mode: "HTML",
      reply_markup: kaiwaTrackPickerKeyboard(),
    });
  });

  bot.callbackQuery("go:kaiwa", async (ctx) => {
    if (!ctx.from) return;
    await safeAnswerCallback(ctx);
    if (!(await ensureAiReady(ctx))) return;
    const { user } = await deps.usersService.findOrCreateByTelegram(ctx.from);
    await safeEditOrReplyHtml(
      ctx,
      renderKaiwaTrackPicker(user.preferredKaiwaTrack),
      kaiwaTrackPickerKeyboard(),
    );
  });

  bot.command("shadow", async (ctx) => {
    await launchShadowing(ctx, false);
  });

  bot.callbackQuery("go:shadow", async (ctx) => {
    await Promise.all([safeAnswerCallback(ctx, "Đang tạo câu Shadowing 🎙️"), launchShadowing(ctx, true)]);
  });

  // --- Kaiwa Callbacks ---
  bot.callbackQuery(/^kw:start:([A-Z_]+)$/, async (ctx) => {
    const track = ctx.match[1] ?? "";
    if (!VALID_KAIWA_TRACKS.has(track)) {
      await safeAnswerCallback(ctx);
      return;
    }
    await Promise.all([
      safeAnswerCallback(ctx, "Đang mở tình huống Kaiwa 💬"),
      launchKaiwaTrack(ctx, track as KaiwaTrack, true),
    ]);
  });

  bot.callbackQuery("kw:hint", async (ctx) => {
    await safeAnswerCallback(ctx);
    const state = ctx.session.kaiwa;
    if (!state || state.lastHints.length === 0) {
      await ctx.reply("Chưa có gợi ý cho lượt này 🌸 Bạn cứ thử nói ngắn gọn theo ý mình nhé!");
      return;
    }
    await ctx.reply(renderKaiwaHintsMessage(state.lastHints), { parse_mode: "HTML" });
  });

  bot.callbackQuery("kw:guide", async (ctx) => {
    await safeAnswerCallback(ctx);
    const state = ctx.session.kaiwa;
    if (ctx.session.mode !== "IN_KAIWA" || !state) {
      await ctx.reply("Phiên Kaiwa này đã kết thúc rồi 🌸 Bấm /kaiwa để mở tình huống mới nhé!");
      return;
    }
    if (state.lastGuidedChoices.length === 0) {
      await ctx.reply("Lượt này chưa có nút chọn nhanh — bạn thử gửi voice hoặc gõ ngắn nhé 🌸");
      return;
    }
    await ctx.reply(renderKaiwaGuidedChoicesMessage(state.lastGuidedChoices), {
      parse_mode: "HTML",
      reply_markup: kaiwaGuidedChoicesKeyboard(state.lastGuidedChoices),
    });
  });

  bot.callbackQuery(/^kw:pick:(\d+)$/, async (ctx) => {
    const idx = Number(ctx.match[1]);
    const state = ctx.session.kaiwa;
    const picked = state?.lastGuidedChoices[idx];
    if (ctx.session.mode !== "IN_KAIWA" || !state || !picked) {
      await safeAnswerCallback(ctx, "Nút này đã cũ rồi 🌸");
      return;
    }
    const pickedText = typeof picked === "string" ? picked : picked.jp;
    await safeAnswerCallback(ctx, "Đang gửi phản hồi...");
    await processKaiwaReply(ctx, {
      inputType: TurnInputType.OPTION_CLICK,
      text: pickedText,
    });
  });

  bot.callbackQuery("kw:text", async (ctx) => {
    await safeAnswerCallback(ctx);
    const state = ctx.session.kaiwa;
    if (!state) return;
    state.textHidden = false;
    await ctx.reply(
      `👀 <b>Phụ đề lượt vừa rồi:</b>\n<b>${escapeHtml(state.lastBotReplyJp)}</b>\n<i>(${escapeHtml(state.lastBotReplyVi)})</i>`,
      { parse_mode: "HTML" },
    );
  });

  bot.callbackQuery("kw:aud", async (ctx) => {
    await safeAnswerCallback(ctx, "Đang phát lại audio 🔊");
    const state = ctx.session.kaiwa;
    if (!state || !ctx.chat) return;

    try {
      if (state.lastBotAudioFileId) {
        await deps.audioService.replayAudioFileId(ctx.api, ctx.chat.id, state.lastBotAudioFileId);
      } else {
        const fileId = await deps.audioService.sendAdhocSpeech(
          ctx.api,
          ctx.chat.id,
          state.lastBotReplyJp,
          "Kaiwa Audio",
        );
        state.lastBotAudioFileId = fileId;
      }
    } catch {
      await ctx.reply("Moshi Moshi chưa phát lại được âm thanh lúc này 😅");
    }
  });

  bot.callbackQuery("kw:end", async (ctx) => {
    if (!ctx.from) return;
    const kaiwaService = await ensureAiReady(ctx);
    if (!kaiwaService) return;

    const state = ctx.session.kaiwa;
    if (ctx.session.mode !== "IN_KAIWA" || !state) {
      await safeAnswerCallback(ctx, "Phiên Kaiwa này đã kết thúc rồi 🌸");
      return;
    }

    await safeAnswerCallback(ctx, "Đang tổng kết Recap Card ✨");
    try {
      const { user } = await deps.usersService.findOrCreateByTelegram(ctx.from);
      const recap = await kaiwaService.completeSession(user, state.sessionId);
      ctx.session.mode = "IDLE";
      state.saveablePhrases = recap.saveablePhrases;
      state.savedPhraseIndexes = [];

      await ctx.reply(renderKaiwaRecapCard(recap), {
        parse_mode: "HTML",
        reply_markup: kaiwaRecapKeyboard(recap.saveablePhrases, []),
      });
    } catch (err) {
      await handleAiError(ctx, err);
    }
  });

  bot.callbackQuery(/^kw:save:(\d+)$/, async (ctx) => {
    if (!ctx.from) return;
    const kaiwaService = await ensureAiReady(ctx);
    if (!kaiwaService) return;

    const idx = Number(ctx.match[1]);
    const state = ctx.session.kaiwa;
    const phrase = state?.saveablePhrases[idx];
    if (!state || !phrase) {
      await safeAnswerCallback(ctx, "Cụm từ này đã hết hạn phiên 🌸");
      return;
    }

    if (state.savedPhraseIndexes.includes(idx)) {
      await safeAnswerCallback(ctx, "Bạn đã lưu cụm này vào SRS rồi ✅");
      return;
    }

    const { user } = await deps.usersService.findOrCreateByTelegram(ctx.from);
    await kaiwaService.savePhraseToPersonalSrs(user.id, phrase, state.jlptLevel);
    state.savedPhraseIndexes.push(idx);

    await safeAnswerCallback(ctx, `✅ Đã lưu "${phrase.word}" vào SRS!`);
    try {
      await ctx.editMessageReplyMarkup({
        reply_markup: kaiwaRecapKeyboard(state.saveablePhrases, state.savedPhraseIndexes),
      });
    } catch {
      // Ignore if message markup cannot be edited
    }
  });

  // --- Shadowing Callbacks ---
  bot.callbackQuery("sh:new", async (ctx) => {
    await Promise.all([safeAnswerCallback(ctx, "Đang tạo câu mới 🎙️"), launchShadowing(ctx, true)]);
  });

  bot.callbackQuery("sh:aud", async (ctx) => {
    await safeAnswerCallback(ctx, "Đang phát lại mẫu 🔊");
    const sh = ctx.session.shadowing;
    if (!sh || !ctx.chat) return;
    try {
      if (sh.audioFileId) {
        await deps.audioService.replayAudioFileId(ctx.api, ctx.chat.id, sh.audioFileId);
      } else {
        sh.audioFileId = await deps.audioService.sendAdhocSpeech(
          ctx.api,
          ctx.chat.id,
          sh.sentenceJp,
          "Shadowing mẫu",
        );
      }
    } catch {
      await ctx.reply("Moshi Moshi chưa phát lại được âm thanh lúc này 😅");
    }
  });

  bot.callbackQuery("sh:stop", async (ctx) => {
    ctx.session.mode = "IDLE";
    ctx.session.shadowing = undefined;
    await Promise.all([
      safeAnswerCallback(ctx, "Hoàn thành luyện phát âm ✨"),
      safeEditOrReplyHtml(
        ctx,
        `おつかれさま！Bạn đã hoàn thành lượt luyện Shadowing rồi ✨ Hẹn gặp bạn ở phiên học tiếp theo nhé 🌸`,
        homeActionKeyboard(),
      ),
    ]);
  });

  // --- Voice Message Handler (routes IN_KAIWA & IN_SHADOWING) ---
  bot.on("message:voice", async (ctx) => {
    if (!ctx.from || !ctx.chat) return;
    const mode = ctx.session.mode;
    const voice = ctx.message.voice;

    if (mode !== "IN_KAIWA" && mode !== "IN_SHADOWING") {
      await ctx.reply(
        `🎙️ Moshi Moshi nhận được tin nhắn thoại của bạn rồi! Hãy gõ /kaiwa hoặc /shadow trước để mình luyện nói cùng bạn nhé 🌸`,
        { reply_markup: homeActionKeyboard() },
      );
      return;
    }

    const maxSec = mode === "IN_SHADOWING" ? MAX_SHADOW_VOICE_SECONDS : MAX_KAIWA_VOICE_SECONDS;
    if (voice.duration > maxSec) {
      await ctx.reply(
        `Đoạn voice hơi dài (${voice.duration}s > ${maxSec}s) 😅 Bạn thử nói ngắn gọn trong ${maxSec} giây giúp mình nhé!`,
      );
      return;
    }

    let voiceInput: VoiceAudioInput;
    try {
      voiceInput = await downloadTelegramVoice({
        botToken: deps.botToken,
        api: ctx.api,
        fileId: voice.file_id,
        durationSeconds: voice.duration,
      });
    } catch (err) {
      deps.logger.warn({ err }, "Failed downloading Telegram voice message");
      await ctx.reply(
        "Moshi Moshi chưa tải được đoạn voice vừa rồi 😅 Bạn thử nói lại gần mic hơn hoặc gõ text giúp mình nhé.",
      );
      return;
    }

    if (mode === "IN_KAIWA") {
      await processKaiwaReply(ctx, {
        inputType: TurnInputType.VOICE,
        voice: voiceInput,
        userAudioFileId: voice.file_id,
      });
      return;
    }

    // IN_SHADOWING evaluation
    const sh = ctx.session.shadowing;
    const kaiwaService = await ensureAiReady(ctx);
    if (!sh || !kaiwaService) return;

    void ctx.api.sendChatAction(ctx.chat.id, "typing").catch(() => {});
    try {
      const { user } = await deps.usersService.findOrCreateByTelegram(ctx.from);
      const evalRes = await kaiwaService.evaluateShadowingVoice(
        user,
        sh.sentenceJp,
        sh.sentenceReading,
        voiceInput,
      );
      sh.attempts += 1;

      await ctx.reply(renderShadowingResultCard(evalRes), {
        parse_mode: "HTML",
        reply_markup: shadowingKeyboard(),
      });
    } catch (err) {
      await handleAiError(ctx, err);
    }
  });

  // --- Text Message Handler during active Kaiwa ---
  bot.on("message:text", async (ctx, next) => {
    const text = ctx.message.text.trim();
    if (text.startsWith("/")) {
      await next();
      return;
    }

    if (ctx.session.mode === "IN_KAIWA" && ctx.session.kaiwa) {
      await processKaiwaReply(ctx, {
        inputType: TurnInputType.TEXT,
        text: text.slice(0, 500),
      });
      return;
    }

    await next();
  });
}
