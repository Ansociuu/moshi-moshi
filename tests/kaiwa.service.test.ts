import {
  JlptLevel,
  KaiwaSessionStatus,
  KaiwaTrack,
  LearningPhase,
  TurnInputType,
  TurnRole,
  VocabDomain,
  type PrismaClient,
  type User,
} from "@prisma/client";
import { describe, expect, it, vi } from "vitest";
import { createLogger } from "../src/lib/logger.js";
import type { AiQuotaService } from "../src/modules/ai/ai-quota.service.js";
import type { AiProvider } from "../src/modules/ai/ai.provider.js";
import { KaiwaService } from "../src/modules/kaiwa/kaiwa.service.js";

function makeUser(): User {
  return {
    id: "user-1",
    telegramId: BigInt(12345),
    username: "ansociuu",
    displayName: "An",
    currentJlpt: JlptLevel.N3,
    targetJlpt: JlptLevel.N2,
    learningPhase: LearningPhase.SWEEP_N3,
    examDate: new Date("2027-07-04T00:00:00.000Z"),
    workStartDate: new Date("2028-01-01T00:00:00.000Z"),
    profession: "IT_SOFTWARE",
    timezone: "Asia/Ho_Chi_Minh",
    dailyVocabTime: "08:00",
    dailyKaiwaTime: "20:00",
    dailyNewLimit: 10,
    dailySweepLimit: 20,
    dailyReviewCap: 15,
    showRomaji: false,
    hideKaiwaTextFirst: false,
    preferredKaiwaTrack: KaiwaTrack.IT_ENGINEERING,
    dailyAiQuota: 30,
    isAdmin: true,
    isActive: true,
    createdAt: new Date(),
    updatedAt: new Date(),
  };
}

const SAMPLE_USAGE = {
  provider: "gemini",
  model: "gemini-3.5-flash-lite",
  inputTokens: 200,
  outputTokens: 120,
  estimatedCostUsd: 0.000068,
};

describe("KaiwaService (TC-13, TC-14, TC-16, TC-17)", () => {
  const logger = createLogger("silent");

  it("injects user weak/recent SRS target words into a new KaiwaSession (TC-13)", async () => {
    const createSession = vi.fn().mockResolvedValue({ id: "sess-1" });
    const prisma = {
      kaiwaSession: {
        findMany: vi.fn().mockResolvedValue([]),
      },
      userVocabulary: {
        findMany: vi.fn().mockResolvedValue([
          { vocabulary: { id: "v1", word: "確認", reading: "かくにん", meaningVi: "xác nhận" } },
          { vocabulary: { id: "v2", word: "進捗", reading: "しんちょく", meaningVi: "tiến độ" } },
          { vocabulary: { id: "v3", word: "障害", reading: "しょうがい", meaningVi: "sự cố" } },
        ]),
      },
      $transaction: vi.fn(async (cb: (tx: unknown) => Promise<unknown>) =>
        cb({
          kaiwaSession: {
            updateMany: vi.fn().mockResolvedValue({ count: 0 }),
            create: createSession,
          },
        }),
      ),
    } as unknown as PrismaClient;

    const aiProvider: AiProvider = {
      generateKaiwaOpening: vi.fn().mockResolvedValue({
        data: {
          scenarioCode: "it_standup_progress",
          scenarioTitle: "Họp sáng",
          scenarioBriefVi: "Báo cáo tiến độ hôm nay.",
          aiRoleDesc: "Tanaka-san",
          openingJp: "進捗はどうですか？",
          openingVi: "Tiến độ thế nào rồi?",
          hints: [
            {
              patternJp: "今[N]を確認中です。",
              grammarVi: "Dùng ～を確認中です để nói đang kiểm tra việc gì đó.",
              sampleJp: "今ログを確認中です。",
              sampleReading: "いまろぐをかくにんちゅうです。",
              sampleVi: "Hiện mình đang kiểm tra log ạ.",
            },
          ],
          guidedChoices: [
            {
              jp: "順調です。",
              reading: "じゅんちょうです。",
              vi: "Thuận lợi ạ.",
              nuanceVi: "Ngắn gọn",
            },
            {
              jp: "確認中です。",
              reading: "かくにんちゅうです。",
              vi: "Đang kiểm tra ạ.",
              nuanceVi: "Lịch sự",
            },
          ],
        },
        usage: SAMPLE_USAGE,
      }),
      evaluateKaiwaTurn: vi.fn(),
      generateKaiwaRecap: vi.fn(),
      generateShadowingPrompt: vi.fn(),
      evaluateShadowing: vi.fn(),
    };

    const quota = {
      assertWithinQuota: vi.fn().mockResolvedValue({ allowed: true, used: 0, limit: 30, remaining: 30 }),
      recordUsage: vi.fn().mockResolvedValue(undefined),
    } as unknown as AiQuotaService;

    const svc = new KaiwaService(prisma, aiProvider, quota, logger);
    const started = await svc.startKaiwaSession(makeUser(), { track: KaiwaTrack.IT_ENGINEERING });

    expect(started.sessionId).toBe("sess-1");
    expect(started.targetWords.map((w) => w.word)).toEqual(["確認", "進捗", "障害"]);
    expect(quota.recordUsage).toHaveBeenCalledWith(
      expect.objectContaining({ feature: "kaiwa_init" }),
    );
  });

  it("processes final voice turn fast without blocking on Recap, then completes idempotently (TC-14, TC-16)", async () => {
    const sessionRow = {
      id: "sess-1",
      userId: "user-1",
      track: KaiwaTrack.IT_ENGINEERING,
      jlptLevel: JlptLevel.N3,
      scenarioTitle: "Họp sáng",
      scenarioBriefVi: "Báo tiến độ.",
      aiRoleDesc: "Tanaka-san",
      targetVocabIds: ["v1"],
      usedVocabIds: [],
      maxTurns: 2,
      currentTurn: 1,
      status: KaiwaSessionStatus.ACTIVE,
      recapJson: null,
      turns: [{ role: TurnRole.BOT, contentJp: "進捗はどうですか？" }],
    };

    const prisma = {
      kaiwaSession: {
        findFirst: vi.fn().mockResolvedValue(sessionRow),
        update: vi.fn().mockResolvedValue({}),
      },
      vocabulary: {
        findMany: vi
          .fn()
          .mockResolvedValue([{ id: "v1", word: "確認", reading: "かくにん", meaningVi: "xác nhận" }]),
      },
      kaiwaTurn: {
        create: vi.fn().mockResolvedValue({}),
      },
      $transaction: vi.fn().mockResolvedValue([]),
    } as unknown as PrismaClient;

    const aiProvider: AiProvider = {
      generateKaiwaOpening: vi.fn(),
      evaluateKaiwaTurn: vi.fn().mockResolvedValue({
        data: {
          transcriptJp: "今確認中です。",
          transcriptVi: "Hiện tại mình đang kiểm tra ạ.",
          usedTargetWords: ["確認"],
          isUnderstandable: true,
          feedbackVi: "Chuẩn rồi!",
          naturalSuggestionJp: "ただいま確認中です。",
          naturalSuggestionVi: "Hiện tôi đang xác nhận ạ.",
          shouldEnd: true,
          botReplyJp: "承知しました！お願いします。",
          botReplyVi: "Tôi rõ rồi! Nhờ bạn nhé.",
          hints: [],
          guidedChoices: [],
        },
        usage: { ...SAMPLE_USAGE, audioSeconds: 4 },
      }),
      generateKaiwaRecap: vi.fn().mockResolvedValue({
        data: {
          summaryVi: "Hoàn thành xuất sắc!",
          strengthVi: "Phản xạ nhanh.",
          keyTakeawayVi: "Dùng 確認中です rất gọn.",
          saveablePhrases: [
            {
              word: "確認中",
              reading: "かくにんちゅう",
              hanViet: "XÁC NHẬN TRUNG",
              meaningVi: "đang kiểm tra",
              exampleJp: "ただいま確認中です。",
              exampleVi: "Hiện tôi đang kiểm tra.",
            },
          ],
        },
        usage: SAMPLE_USAGE,
      }),
      generateShadowingPrompt: vi.fn(),
      evaluateShadowing: vi.fn(),
    };

    const quota = {
      assertWithinQuota: vi.fn().mockResolvedValue({ allowed: true, used: 1, limit: 30, remaining: 29 }),
      recordUsage: vi.fn().mockResolvedValue(undefined),
    } as unknown as AiQuotaService;

    const svc = new KaiwaService(prisma, aiProvider, quota, logger);
    const res = await svc.processUserTurn(makeUser(), "sess-1", {
      inputType: TurnInputType.VOICE,
      voice: { mimeType: "audio/ogg", base64Audio: "T2dnUw==", durationSeconds: 4 },
      userAudioFileId: "tg_voice_1",
    });

    expect(res.completed).toBe(true);
    expect(res.newlyUsedWords).toEqual(["確認"]);
    expect(quota.recordUsage).toHaveBeenCalledTimes(1); // Only kaiwa_turn; Recap runs in parallel in handler!
    expect(aiProvider.generateKaiwaRecap).not.toHaveBeenCalled();

    const recap = await svc.completeSession(makeUser(), "sess-1");
    expect(recap.saveablePhrases[0]?.word).toBe("確認中");
    expect(quota.recordUsage).toHaveBeenCalledTimes(2); // Now kaiwa_turn + kaiwa_recap

    // Calling completeSession again on an already-COMPLETED session returns cached Recap without calling Gemini
    (prisma.kaiwaSession.findFirst as ReturnType<typeof vi.fn>).mockResolvedValueOnce({
      ...sessionRow,
      status: KaiwaSessionStatus.COMPLETED,
      recapJson: recap,
    });
    const cachedRecap = await svc.completeSession(makeUser(), "sess-1");
    expect(cachedRecap.summaryVi).toBe("Hoàn thành xuất sắc!");
    expect(aiProvider.generateKaiwaRecap).toHaveBeenCalledTimes(1);
  });

  it("saves Recap phrase into user-scoped USER_CUSTOM vocabulary + SRS queue", async () => {
    const vocabUpsert = vi.fn().mockResolvedValue({ id: "custom-v1" });
    const uvUpsert = vi.fn().mockResolvedValue({});
    const prisma = {
      vocabulary: { upsert: vocabUpsert },
      userVocabulary: { upsert: uvUpsert },
    } as unknown as PrismaClient;

    const svc = new KaiwaService(
      prisma,
      {} as AiProvider,
      {} as AiQuotaService,
      logger,
    );

    const saved = await svc.savePhraseToPersonalSrs(
      "user-1",
      {
        word: "確認中",
        reading: "かくにんちゅう",
        hanViet: "xác nhận trung",
        meaningVi: "đang kiểm tra",
        exampleJp: "今確認中です。",
        exampleVi: "Tôi đang kiểm tra.",
      },
      JlptLevel.N3,
    );

    expect(saved.vocabularyId).toBe("custom-v1");
    expect(vocabUpsert).toHaveBeenCalledWith(
      expect.objectContaining({
        create: expect.objectContaining({
          scopeKey: "user-1",
          ownerUserId: "user-1",
          domain: VocabDomain.USER_CUSTOM,
          hanViet: "XÁC NHẬN TRUNG",
        }),
      }),
    );
    expect(uvUpsert).toHaveBeenCalledTimes(1);
  });

  it("evaluates Shadowing voice repeat and logs shadowing_eval usage (TC-17)", async () => {
    const aiProvider: AiProvider = {
      generateKaiwaOpening: vi.fn(),
      evaluateKaiwaTurn: vi.fn(),
      generateKaiwaRecap: vi.fn(),
      generateShadowingPrompt: vi.fn(),
      evaluateShadowing: vi.fn().mockResolvedValue({
        data: {
          heardJp: "ただいま確認中です。",
          scoreLabel: "EXCELLENT",
          praiseVi: "Phát âm chuẩn và tự nhiên!",
          fixTipVi: "Giữ vững phong độ nhé.",
          retryRecommended: false,
        },
        usage: { ...SAMPLE_USAGE, audioSeconds: 3 },
      }),
    };
    const quota = {
      assertWithinQuota: vi.fn().mockResolvedValue({ allowed: true, used: 2, limit: 30, remaining: 28 }),
      recordUsage: vi.fn().mockResolvedValue(undefined),
    } as unknown as AiQuotaService;

    const svc = new KaiwaService({} as PrismaClient, aiProvider, quota, logger);
    const out = await svc.evaluateShadowingVoice(
      makeUser(),
      "ただいま確認中です。",
      "ただいまかくにんちゅうです。",
      { mimeType: "audio/ogg", base64Audio: "T2dnUw==", durationSeconds: 3 },
    );

    expect(out.scoreLabel).toBe("EXCELLENT");
    expect(quota.recordUsage).toHaveBeenCalledWith(
      expect.objectContaining({ feature: "shadowing_eval" }),
    );
  });
});
