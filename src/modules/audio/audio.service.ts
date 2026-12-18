import type { PrismaClient } from "@prisma/client";
import { InputFile, type Api } from "grammy";
import type { AppLogger } from "../../lib/logger.js";
import type { TtsProvider } from "./tts.provider.js";

export type AudioKind = "word" | "example";

export class AudioService {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly ttsProvider: TtsProvider,
    private readonly logger: AppLogger,
    private readonly defaultVoice: string = "ja-JP-NanamiNeural",
  ) {}

  /**
   * Plays vocabulary word or example audio to a Telegram chat using Telegram file_id cache.
   * Never holds a DB transaction open during TTS generation or Telegram API upload.
   */
  async sendVocabAudio(
    api: Api,
    chatId: number | string,
    vocabularyId: string,
    kind: AudioKind,
  ): Promise<{ cacheHit: boolean; fileId: string }> {
    const vocab = await this.prisma.vocabulary.findUnique({
      where: { id: vocabularyId },
      select: {
        id: true,
        word: true,
        reading: true,
        exampleJp: true,
        audioFileId: true,
        exampleAudioFileId: true,
      },
    });

    if (!vocab) {
      throw new Error(`Vocabulary ${vocabularyId} not found`);
    }

    const cachedFileId = kind === "word" ? vocab.audioFileId : vocab.exampleAudioFileId;
    if (cachedFileId) {
      await api.sendAudio(chatId, cachedFileId);
      return { cacheHit: true, fileId: cachedFileId };
    }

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
    try {
      await this.prisma.vocabulary.update({
        where: { id: vocab.id },
        data: kind === "word" ? { audioFileId: newFileId } : { exampleAudioFileId: newFileId },
      });
    } catch (err) {
      this.logger.warn({ err, vocabularyId: vocab.id, kind }, "Failed to persist Telegram audio file_id cache");
    }

    return { cacheHit: false, fileId: newFileId };
  }
}
