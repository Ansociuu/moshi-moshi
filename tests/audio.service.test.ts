import type { PrismaClient } from "@prisma/client";
import type { Api } from "grammy";
import { describe, expect, it, vi } from "vitest";
import { createLogger } from "../src/lib/logger.js";
import { AudioService } from "../src/modules/audio/audio.service.js";
import type { TtsProvider } from "../src/modules/audio/tts.provider.js";

describe("AudioService Telegram file_id Caching & IDOR Guard (TC-06)", () => {
  const logger = createLogger("silent");

  it("synthesizes once on cache miss, stores file_id in DB+RAM, and skips both DB and TTS on 2nd play", async () => {
    const findUnique = vi.fn().mockResolvedValueOnce({
      id: "v-1",
      word: "確認",
      reading: "かくにん",
      exampleJp: "設定を確認してください。",
      audioFileId: null,
      exampleAudioFileId: null,
      ownerUserId: null,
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
      sendChatAction: vi.fn().mockResolvedValue(true),
      sendAudio: vi.fn().mockResolvedValue({ audio: { file_id: "tg_cached_file_123" } }),
    } as unknown as Api;

    const audioService = new AudioService(prisma, ttsProvider, logger);

    // 1st play: cache miss -> calls TTS + persists file_id
    const first = await audioService.sendVocabAudio(api, 12345, "v-1", "word", "user-a");
    expect(first.cacheHit).toBe(false);
    expect(first.fileId).toBe("tg_cached_file_123");
    expect(ttsProvider.synthesize).toHaveBeenCalledTimes(1);
    expect(findUnique).toHaveBeenCalledTimes(1);
    expect(update).toHaveBeenCalledWith({
      where: { id: "v-1" },
      data: { audioFileId: "tg_cached_file_123" },
    });

    // 2nd play: RAM cache hit -> 0 DB reads, 0 TTS calls!
    const second = await audioService.sendVocabAudio(api, 12345, "v-1", "word", "user-a");
    expect(second.cacheHit).toBe(true);
    expect(second.fileId).toBe("tg_cached_file_123");
    expect(ttsProvider.synthesize).toHaveBeenCalledTimes(1);
    expect(findUnique).toHaveBeenCalledTimes(1);
    expect(api.sendAudio).toHaveBeenCalledTimes(2);
  });

  it("blocks IDOR access to another user's private custom vocabulary audio", async () => {
    const prisma = {
      vocabulary: {
        findUnique: vi.fn().mockResolvedValue({
          id: "v-private",
          word: "秘密",
          reading: "ひみつ",
          exampleJp: null,
          audioFileId: null,
          exampleAudioFileId: null,
          ownerUserId: "user-owner",
        }),
      },
    } as unknown as PrismaClient;

    const ttsProvider: TtsProvider = { synthesize: vi.fn() };
    const api = { sendAudio: vi.fn() } as unknown as Api;
    const audioService = new AudioService(prisma, ttsProvider, logger);

    await expect(
      audioService.sendVocabAudio(api, 12345, "v-private", "word", "user-other"),
    ).rejects.toThrow(/not found/);
    expect(ttsProvider.synthesize).not.toHaveBeenCalled();
  });
});
