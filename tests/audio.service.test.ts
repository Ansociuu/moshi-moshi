import type { PrismaClient } from "@prisma/client";
import type { Api } from "grammy";
import { describe, expect, it, vi } from "vitest";
import { createLogger } from "../src/lib/logger.js";
import { AudioService } from "../src/modules/audio/audio.service.js";
import type { TtsProvider } from "../src/modules/audio/tts.provider.js";

describe("AudioService Telegram file_id Caching (TC-06)", () => {
  const logger = createLogger("silent");

  it("synthesizes once on cache miss, stores file_id, and skips TTS on cache hit", async () => {
    const findUnique = vi
      .fn()
      .mockResolvedValueOnce({
        id: "v-1",
        word: "確認",
        reading: "かくにん",
        exampleJp: "設定を確認してください。",
        audioFileId: null,
        exampleAudioFileId: null,
      })
      .mockResolvedValueOnce({
        id: "v-1",
        word: "確認",
        reading: "かくにん",
        exampleJp: "設定を確認してください。",
        audioFileId: "tg_cached_file_123",
        exampleAudioFileId: null,
      });

    const update = vi.fn().mockResolvedValue({});
    const prisma = {
      vocabulary: { findUnique, update },
    } as unknown as PrismaClient;

    const ttsProvider: TtsProvider = {
      synthesize: vi.fn().mockResolvedValue({
        audioBuffer: Buffer.from("fake-mp3-bytes"),
        filename: "moshi_moshi.mp3",
      }),
    };

    const api = {
      sendAudio: vi.fn().mockResolvedValue({ audio: { file_id: "tg_cached_file_123" } }),
    } as unknown as Api;

    const audioService = new AudioService(prisma, ttsProvider, logger);

    // 1st play: cache miss -> calls TTS + persists file_id
    const first = await audioService.sendVocabAudio(api, 12345, "v-1", "word");
    expect(first.cacheHit).toBe(false);
    expect(first.fileId).toBe("tg_cached_file_123");
    expect(ttsProvider.synthesize).toHaveBeenCalledTimes(1);
    expect(update).toHaveBeenCalledWith({
      where: { id: "v-1" },
      data: { audioFileId: "tg_cached_file_123" },
    });

    // 2nd play: cache hit -> zero TTS calls!
    const second = await audioService.sendVocabAudio(api, 12345, "v-1", "word");
    expect(second.cacheHit).toBe(true);
    expect(second.fileId).toBe("tg_cached_file_123");
    expect(ttsProvider.synthesize).toHaveBeenCalledTimes(1);
    expect(api.sendAudio).toHaveBeenCalledTimes(2);
  });
});
