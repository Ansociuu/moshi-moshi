import type { PrismaClient } from "@prisma/client";
import { InputFile, type Api } from "grammy";
import { TtlLruCache } from "../../lib/cache.js";
import type { AppLogger } from "../../lib/logger.js";
import type { TtsProvider } from "./tts.provider.js";

export type AudioKind = "word" | "example";

export class AudioService {
  // In-memory cache of Telegram file_id skips DB read on repeat plays
  private readonly fileIdCache = new TtlLruCache<string, string>(2_000, 60 * 60_000);

  constructor(
    private readonly prisma: PrismaClient,
    private readonly ttsProvider: TtsProvider,
    private readonly logger: AppLogger,
    private readonly defaultVoice: string = "ja-JP-NanamiNeural",
  ) {}

  /**
   * Plays vocabulary word or example audio to a Telegram chat using RAM + DB Telegram file_id cache.
   * Never holds a DB transaction open during TTS generation or Telegram API upload.
   */
  async sendVocabAudio(
    api: Api,
    chatId: number | string,
    vocabularyId: string,
    kind: AudioKind,
    userId?: string,
  ): Promise<{ cacheHit: boolean; fileId: string }> {
    const memKey = `${vocabularyId}:${kind}`;
    const memFileId = this.fileIdCache.get(memKey);
    if (memFileId) {
      await api.sendAudio(chatId, memFileId);
      return { cacheHit: true, fileId: memFileId };
    }

    const vocab = await this.prisma.vocabulary.findUnique({
      where: { id: vocabularyId },
      select: {
        id: true,
        word: true,
        reading: true,
        exampleJp: true,
        audioFileId: true,
        exampleAudioFileId: true,
        ownerUserId: true,
      },
    });

    if (!vocab || (vocab.ownerUserId != null && vocab.ownerUserId !== userId)) {
      throw new Error(`Vocabulary ${vocabularyId} not found`);
    }

    const cachedFileId = kind === "word" ? vocab.audioFileId : vocab.exampleAudioFileId;
    if (cachedFileId) {
      this.fileIdCache.set(memKey, cachedFileId);
      await api.sendAudio(chatId, cachedFileId);
      return { cacheHit: true, fileId: cachedFileId };
    }

    // Show native Telegram "sending audio..." indicator immediately while Edge TTS runs
    void api.sendChatAction(chatId, "upload_voice").catch(() => {});

    const textToSpeak = kind === "word" ? vocab.reading : (vocab.exampleJp ?? vocab.reading);
    const title = kind === "word" ? `${vocab.word} (${vocab.reading})` : `Ví dụ: ${vocab.word}`;

    const { audioBuffer, filename } = await this.ttsProvider.synthesize(
      textToSpeak,
      this.defaultVoice,
    );

    const sent = await api.sendAudio(chatId, new InputFile(audioBuffer, filename), {
      title,
      performer: "Moshi Moshi 🌸",
    });

    const newFileId = sent.audio.file_id;
    this.fileIdCache.set(memKey, newFileId);

    try {
      await this.prisma.vocabulary.update({
        where: { id: vocab.id },
        data: kind === "word" ? { audioFileId: newFileId } : { exampleAudioFileId: newFileId },
      });
    } catch (err) {
      this.logger.warn(
        { err, vocabularyId: vocab.id, kind },
        "Failed to persist Telegram audio file_id cache",
      );
    }

    return { cacheHit: false, fileId: newFileId };
  }

  /**
   * Synthesizes ad-hoc Japanese speech (for dynamic Kaiwa replies or Shadowing sentences)
   * and returns the Telegram file_id so it can be replayed via replayAudioFileId() at $0 cost.
   */
  async sendAdhocSpeech(
    api: Api,
    chatId: number | string,
    textJp: string,
    title: string,
    voice?: string,
  ): Promise<string> {
    void api.sendChatAction(chatId, "upload_voice").catch(() => {});

    const { audioBuffer, filename } = await this.ttsProvider.synthesize(
      textJp,
      voice ?? this.defaultVoice,
    );

    const sent = await api.sendAudio(chatId, new InputFile(audioBuffer, filename), {
      title,
      performer: "Moshi Moshi 🌸",
    });

    return sent.audio.file_id;
  }

  async replayAudioFileId(api: Api, chatId: number | string, fileId: string): Promise<void> {
    await api.sendAudio(chatId, fileId);
  }
}
