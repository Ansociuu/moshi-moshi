import {
  FsrsState,
  JlptLevel,
  KaiwaMode,
  KaiwaSessionStatus,
  KaiwaTrack,
  LearningPhase,
  TurnInputType,
  TurnRole,
  VocabDomain,
  type Prisma,
  type PrismaClient,
  type User,
} from "@prisma/client";
import type { AppLogger } from "../../lib/logger.js";
import type { AiQuotaService } from "../ai/ai-quota.service.js";
import { AiQuotaExceededError } from "../ai/ai-quota.service.js";
import type {
  AiProvider,
  KaiwaHistoryTurn,
  TargetVocabPromptItem,
  VoiceAudioInput,
} from "../ai/ai.provider.js";
import type {
  KaiwaOpeningOutput,
  KaiwaRecapOutput,
  KaiwaTurnOutput,
  SaveablePhrase,
  ShadowingEvalOutput,
  ShadowingPromptOutput,
} from "../ai/ai.schemas.js";
import { pickScenarioForTrack } from "../ai/scenarios.js";

export interface StartedKaiwaSession {
  sessionId: string;
  track: KaiwaTrack;
  jlptLevel: JlptLevel;
  maxTurns: number;
  targetWords: TargetVocabPromptItem[];
  opening: KaiwaOpeningOutput;
}

export interface KaiwaTurnProcessResult {
  turnNumber: number;
  maxTurns: number;
  turnOutput: KaiwaTurnOutput;
  newlyUsedWords: string[];
  completed: boolean;
}

export function resolveKaiwaJlptLevel(user: User): JlptLevel {
  switch (user.learningPhase) {
    case LearningPhase.SPRINT_N2:
    case LearningPhase.JAPAN_WORK_PREP:
      return JlptLevel.N2;
    case LearningPhase.SWEEP_N3:
      return JlptLevel.N3;
    case LearningPhase.SWEEP_N5_N4:
      return user.currentJlpt === JlptLevel.N5 ? JlptLevel.N4 : user.currentJlpt;
    default:
      return user.targetJlpt;
  }
}

export class KaiwaService {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly aiProvider: AiProvider,
    private readonly aiQuotaService: AiQuotaService,
    private readonly logger: AppLogger,
  ) {}

  /**
   * Picks 2-3 target words from user's weak/recent SRS words so vocabulary transfers into speech.
   * Falls back to curated global IT/JLPT words if the user has not enrolled SRS words yet.
   */
  async selectTargetWords(
    userId: string,
    track: KaiwaTrack,
    limit: number = 3,
  ): Promise<TargetVocabPromptItem[]> {
    const userWords = await this.prisma.userVocabulary.findMany({
      where: {
        userId,
        isSuspended: false,
        isMasteredBySweep: false,
      },
      orderBy: [{ lapses: "desc" }, { lastReviewAt: "desc" }, { firstSeenAt: "desc" }],
      take: limit,
      include: {
        vocabulary: {
          select: { id: true, word: true, reading: true, meaningVi: true },
        },
      },
    });

    const picked: TargetVocabPromptItem[] = userWords.map((u) => ({
      id: u.vocabulary.id,
      word: u.vocabulary.word,
      reading: u.vocabulary.reading,
      meaningVi: u.vocabulary.meaningVi,
    }));

    if (picked.length >= limit) {
      return picked;
    }

    const pickedIds = picked.map((p) => p.id);
    const preferredDomain =
      track === KaiwaTrack.IT_ENGINEERING
        ? VocabDomain.IT_SOFTWARE
        : track === KaiwaTrack.DAILY_LIFE
          ? VocabDomain.JAPAN_LIFE
          : VocabDomain.JLPT_CORE;

    const fallback = await this.prisma.vocabulary.findMany({
      where: {
        scopeKey: "GLOBAL",
        isActive: true,
        id: { notIn: pickedIds },
        domain: { in: [preferredDomain, VocabDomain.JLPT_CORE] },
      },
      orderBy: [{ frequencyRank: "asc" }],
      take: limit - picked.length,
      select: { id: true, word: true, reading: true, meaningVi: true },
    });

    return [...picked, ...fallback];
  }

  async startKaiwaSession(
    user: User,
    options: { track?: KaiwaTrack; deliveryId?: string; maxTurns?: number } = {},
  ): Promise<StartedKaiwaSession> {
    const track = options.track ?? user.preferredKaiwaTrack;
    const jlptLevel = resolveKaiwaJlptLevel(user);
    const maxTurns = options.maxTurns ?? 4;

    const [, recentSessions, targetWords] = await Promise.all([
      this.aiQuotaService.assertWithinQuota(user.id, user.timezone, user.dailyAiQuota),
      this.prisma.kaiwaSession.findMany({
        where: { userId: user.id },
        orderBy: { startedAt: "desc" },
        take: 5,
        select: { scenarioCode: true },
      }),
      this.selectTargetWords(user.id, track, 3),
    ]);

    const recentCodes = recentSessions
      .map((s) => s.scenarioCode)
      .filter((c): c is string => Boolean(c));
    const scenario = pickScenarioForTrack(track, recentCodes);

    // External Gemini call runs strictly OUTSIDE any DB transaction
    const aiResult = await this.aiProvider.generateKaiwaOpening({
      jlptLevel,
      track,
      scenarioCode: scenario.code,
      scenarioTitle: scenario.title,
      scenarioDescription: scenario.description,
      politenessStyle: scenario.politenessStyle,
      targetWords,
      maxTurns,
    });

    // Record usage + create new session concurrently to shave a Neon round-trip
    const [, created] = await Promise.all([
      this.aiQuotaService.recordUsage({
        userId: user.id,
        timezone: user.timezone,
        feature: "kaiwa_init",
        usage: aiResult.usage,
      }),
      // Abandon any previously hanging ACTIVE sessions for this user and create new session in short tx
      this.prisma.$transaction(async (tx) => {
        await tx.kaiwaSession.updateMany({
          where: { userId: user.id, status: KaiwaSessionStatus.ACTIVE },
          data: { status: KaiwaSessionStatus.ABANDONED, completedAt: new Date() },
        });

        return tx.kaiwaSession.create({
          data: {
            userId: user.id,
            deliveryId: options.deliveryId ?? null,
            track,
            mode: KaiwaMode.VOICE_FIRST,
            jlptLevel,
            scenarioCode: aiResult.data.scenarioCode,
            scenarioTitle: aiResult.data.scenarioTitle,
            scenarioBriefVi: aiResult.data.scenarioBriefVi,
            aiRoleDesc: aiResult.data.aiRoleDesc,
            targetVocabIds: targetWords.map((w) => w.id),
            usedVocabIds: [],
            maxTurns,
            currentTurn: 0,
            status: KaiwaSessionStatus.ACTIVE,
            turns: {
              create: {
                turnNumber: 0,
                role: TurnRole.BOT,
                inputType: TurnInputType.TEXT,
                contentJp: aiResult.data.openingJp,
                contentVi: aiResult.data.openingVi,
                hintsJson: {
                  hints: aiResult.data.hints,
                  guidedChoices: aiResult.data.guidedChoices,
                } as Prisma.InputJsonValue,
                tokensUsed: aiResult.usage.inputTokens + aiResult.usage.outputTokens,
              },
            },
          },
          select: { id: true },
        });
      }),
    ]);

    return {
      sessionId: created.id,
      track,
      jlptLevel,
      maxTurns,
      targetWords,
      opening: aiResult.data,
    };
  }

  async processUserTurn(
    user: User,
    sessionId: string,
    input: {
      inputType: TurnInputType;
      text?: string;
      voice?: VoiceAudioInput;
      userAudioFileId?: string;
    },
  ): Promise<KaiwaTurnProcessResult> {
    const [session] = await Promise.all([
      this.prisma.kaiwaSession.findFirst({
        where: { id: sessionId, userId: user.id, status: KaiwaSessionStatus.ACTIVE },
        include: {
          turns: { orderBy: [{ turnNumber: "asc" }, { createdAt: "asc" }] },
        },
      }),
      this.aiQuotaService.assertWithinQuota(user.id, user.timezone, user.dailyAiQuota),
    ]);

    if (!session) {
      throw new Error("Active KaiwaSession not found for this user");
    }

    const targetVocabRows =
      session.targetVocabIds.length > 0
        ? await this.prisma.vocabulary.findMany({
            where: { id: { in: session.targetVocabIds } },
            select: { id: true, word: true, reading: true, meaningVi: true },
          })
        : [];

    const nextTurnNumber = session.currentTurn + 1;
    const history: KaiwaHistoryTurn[] = session.turns.map((t) => ({
      role: t.role,
      contentJp: t.contentJp,
    }));

    const userInputPayload =
      input.inputType === TurnInputType.VOICE && input.voice
        ? ({ type: "VOICE", voice: input.voice } as const)
        : ({ type: "TEXT", text: input.text ?? "" } as const);

    // External Gemini call runs strictly OUTSIDE any DB transaction
    const aiResult = await this.aiProvider.evaluateKaiwaTurn({
      jlptLevel: session.jlptLevel,
      track: session.track,
      scenarioTitle: session.scenarioTitle,
      scenarioBriefVi: session.scenarioBriefVi,
      aiRoleDesc: session.aiRoleDesc,
      targetWords: targetVocabRows,
      history,
      currentTurn: nextTurnNumber,
      maxTurns: session.maxTurns,
      userInput: userInputPayload,
    });

    // Map recognized target words back to vocabulary IDs
    const usedWordSet = new Set(aiResult.data.usedTargetWords.map((w) => w.trim()));
    const existingUsedIds = new Set(session.usedVocabIds);
    const newlyUsedWords: string[] = [];

    for (const tv of targetVocabRows) {
      if (
        usedWordSet.has(tv.word) ||
        aiResult.data.transcriptJp.includes(tv.word) ||
        aiResult.data.transcriptJp.includes(tv.reading)
      ) {
        if (!existingUsedIds.has(tv.id)) {
          existingUsedIds.add(tv.id);
          newlyUsedWords.push(tv.word);
        }
      }
    }

    const updatedUsedIds = [...existingUsedIds];
    const shouldComplete = nextTurnNumber >= session.maxTurns || aiResult.data.shouldEnd;

    // Persist turns + usage log concurrently to shave an extra Neon round-trip
    await Promise.all([
      this.aiQuotaService.recordUsage({
        userId: user.id,
        timezone: user.timezone,
        feature: "kaiwa_turn",
        usage: aiResult.usage,
      }),
      this.prisma.$transaction([
        this.prisma.kaiwaTurn.create({
          data: {
            sessionId: session.id,
            turnNumber: nextTurnNumber,
            role: TurnRole.USER,
            inputType: input.inputType,
            contentJp: aiResult.data.transcriptJp,
            audioFileId: input.userAudioFileId ?? null,
            feedbackVi: aiResult.data.feedbackVi,
            naturalSuggestionJp: aiResult.data.naturalSuggestionJp ?? null,
            tokensUsed: aiResult.usage.inputTokens + aiResult.usage.outputTokens,
          },
        }),
        this.prisma.kaiwaTurn.create({
          data: {
            sessionId: session.id,
            turnNumber: nextTurnNumber,
            role: TurnRole.BOT,
            inputType: TurnInputType.TEXT,
            contentJp: aiResult.data.botReplyJp,
            contentVi: aiResult.data.botReplyVi,
            hintsJson: {
              hints: aiResult.data.hints,
              guidedChoices: aiResult.data.guidedChoices,
            } as Prisma.InputJsonValue,
          },
        }),
        this.prisma.kaiwaSession.update({
          where: { id: session.id },
          data: {
            currentTurn: nextTurnNumber,
            usedVocabIds: updatedUsedIds,
          },
        }),
      ]),
    ]);

    return {
      turnNumber: nextTurnNumber,
      maxTurns: session.maxTurns,
      turnOutput: aiResult.data,
      newlyUsedWords,
      completed: shouldComplete,
    };
  }

  async completeSession(user: User, sessionId: string): Promise<KaiwaRecapOutput> {
    const session = await this.prisma.kaiwaSession.findFirst({
      where: { id: sessionId, userId: user.id },
      include: {
        turns: { orderBy: [{ turnNumber: "asc" }, { createdAt: "asc" }] },
      },
    });

    if (!session) {
      throw new Error("KaiwaSession not found");
    }

    // Idempotency guard: if already completed, return persisted Recap without burning extra Gemini calls
    if (session.status === KaiwaSessionStatus.COMPLETED && session.recapJson) {
      return session.recapJson as unknown as KaiwaRecapOutput;
    }

    const targetVocabRows =
      session.targetVocabIds.length > 0
        ? await this.prisma.vocabulary.findMany({
            where: { id: { in: session.targetVocabIds } },
            select: { id: true, word: true, reading: true, meaningVi: true },
          })
        : [];

    const history: KaiwaHistoryTurn[] = session.turns.map((t) => ({
      role: t.role,
      contentJp: t.contentJp,
    }));

    let recap: KaiwaRecapOutput;
    let recapUsage: Awaited<ReturnType<AiProvider["generateKaiwaRecap"]>>["usage"] | null = null;
    try {
      await this.aiQuotaService.assertWithinQuota(user.id, user.timezone, user.dailyAiQuota);
      const aiResult = await this.aiProvider.generateKaiwaRecap({
        jlptLevel: session.jlptLevel,
        track: session.track,
        scenarioTitle: session.scenarioTitle,
        targetWords: targetVocabRows,
        history,
      });

      recap = aiResult.data;
      recapUsage = aiResult.usage;
    } catch (err) {
      if (!(err instanceof AiQuotaExceededError)) {
        this.logger.warn({ err, sessionId }, "Falling back to lightweight Kaiwa recap");
      }
      recap = {
        summaryVi: `Bạn đã hoàn thành buổi luyện Kaiwa "${session.scenarioTitle}" (${session.currentTurn} lượt)!`,
        strengthVi: "Giữ được phản xạ giao tiếp tiếng Nhật liên tục là tiến bộ rất đáng khen.",
        keyTakeawayVi: "Hãy nghe lại các câu gợi ý tự nhiên phía trên và đọc nhại 2-3 lần cho quen miệng nhé.",
        saveablePhrases: [],
      };
    }

    const persistOps: Promise<unknown>[] = [
      this.prisma.kaiwaSession.update({
        where: { id: session.id },
        data: {
          status: KaiwaSessionStatus.COMPLETED,
          completedAt: new Date(),
          recapJson: recap as unknown as Prisma.InputJsonValue,
        },
      }),
    ];
    if (recapUsage) {
      persistOps.push(
        this.aiQuotaService.recordUsage({
          userId: user.id,
          timezone: user.timezone,
          feature: "kaiwa_recap",
          usage: recapUsage,
        }),
      );
    }
    await Promise.all(persistOps);

    return recap;
  }

  /**
   * 1-tap save from Recap Card into user's private custom vocabulary + FSRS review queue.
   * Scoped strictly to ownerUserId = userId via scopeKey = userId.
   */
  async savePhraseToPersonalSrs(
    userId: string,
    phrase: SaveablePhrase,
    jlptLevel: JlptLevel,
    now: Date = new Date(),
  ): Promise<{ vocabularyId: string }> {
    const word = phrase.word.normalize("NFC").trim();
    const reading = phrase.reading.normalize("NFC").trim();

    const vocab = await this.prisma.vocabulary.upsert({
      where: {
        scopeKey_word_reading: {
          scopeKey: userId,
          word,
          reading,
        },
      },
      create: {
        scopeKey: userId,
        ownerUserId: userId,
        word,
        reading,
        hanViet: phrase.hanViet ? phrase.hanViet.normalize("NFC").trim().toUpperCase() : null,
        meaningVi: phrase.meaningVi.normalize("NFC").trim(),
        wordType: "Cụm Kaiwa",
        jlptLevel,
        domain: VocabDomain.USER_CUSTOM,
        tags: ["kaiwa_saved"],
        exampleJp: phrase.exampleJp.normalize("NFC").trim(),
        exampleVi: phrase.exampleVi.normalize("NFC").trim(),
        source: "kaiwa_recap",
        isActive: true,
      },
      update: {
        meaningVi: phrase.meaningVi.normalize("NFC").trim(),
        exampleJp: phrase.exampleJp.normalize("NFC").trim(),
        exampleVi: phrase.exampleVi.normalize("NFC").trim(),
      },
      select: { id: true },
    });

    await this.prisma.userVocabulary.upsert({
      where: {
        userId_vocabularyId: {
          userId,
          vocabularyId: vocab.id,
        },
      },
      create: {
        userId,
        vocabularyId: vocab.id,
        fsrsState: FsrsState.NEW,
        dueAt: now,
        isMasteredBySweep: false,
        isSuspended: false,
      },
      update: {
        isMasteredBySweep: false,
        isSuspended: false,
        dueAt: now,
      },
    });

    return { vocabularyId: vocab.id };
  }

  async startShadowing(user: User, track?: KaiwaTrack): Promise<ShadowingPromptOutput> {
    const chosenTrack = track ?? user.preferredKaiwaTrack;
    const jlptLevel = resolveKaiwaJlptLevel(user);
    const [, targets] = await Promise.all([
      this.aiQuotaService.assertWithinQuota(user.id, user.timezone, user.dailyAiQuota),
      this.selectTargetWords(user.id, chosenTrack, 1),
    ]);

    const aiResult = await this.aiProvider.generateShadowingPrompt({
      jlptLevel,
      track: chosenTrack,
      targetWord: targets[0],
    });

    await this.aiQuotaService.recordUsage({
      userId: user.id,
      timezone: user.timezone,
      feature: "shadowing_init",
      usage: aiResult.usage,
    });

    return aiResult.data;
  }

  async evaluateShadowingVoice(
    user: User,
    referenceJp: string,
    referenceReading: string,
    voice: VoiceAudioInput,
  ): Promise<ShadowingEvalOutput> {
    await this.aiQuotaService.assertWithinQuota(user.id, user.timezone, user.dailyAiQuota);

    const aiResult = await this.aiProvider.evaluateShadowing({
      referenceJp,
      referenceReading,
      voice,
    });

    await this.aiQuotaService.recordUsage({
      userId: user.id,
      timezone: user.timezone,
      feature: "shadowing_eval",
      usage: aiResult.usage,
    });

    return aiResult.data;
  }
}
