import {
  FsrsState,
  JlptLevel,
  LearningPhase,
  VocabDomain,
  type Prisma,
  type PrismaClient,
  type Vocabulary,
} from "@prisma/client";
import type { KanjiBreakdownItem, KanjiService, WordFamilyItem } from "../kanji/kanji.service.js";

export interface VocabCardDetail {
  vocab: Vocabulary;
  kanjiItems: KanjiBreakdownItem[];
  wordFamily: WordFamilyItem[];
}

export function getPhaseVocabFilter(phase: LearningPhase): Prisma.VocabularyWhereInput {
  switch (phase) {
    case LearningPhase.SWEEP_N5_N4:
      return {
        domain: VocabDomain.JLPT_CORE,
        jlptLevel: { in: [JlptLevel.N5, JlptLevel.N4] },
      };
    case LearningPhase.SWEEP_N3:
      return {
        OR: [
          { domain: VocabDomain.JLPT_CORE, jlptLevel: JlptLevel.N3 },
          { domain: VocabDomain.IT_SOFTWARE, jlptLevel: JlptLevel.N3 },
        ],
      };
    case LearningPhase.SPRINT_N2:
      return {
        jlptLevel: JlptLevel.N2,
        domain: { in: [VocabDomain.JLPT_CORE, VocabDomain.IT_SOFTWARE] },
      };
    case LearningPhase.JAPAN_WORK_PREP:
      return {
        domain: { in: [VocabDomain.IT_SOFTWARE, VocabDomain.JAPAN_LIFE] },
      };
    case LearningPhase.MAINTENANCE:
    default:
      return {
        domain: { in: [VocabDomain.JLPT_CORE, VocabDomain.IT_SOFTWARE, VocabDomain.JAPAN_LIFE] },
      };
  }
}

export class VocabService {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly kanjiService: KanjiService,
  ) {}

  async selectNewVocabForUser(
    userId: string,
    phase: LearningPhase,
    limit: number,
  ): Promise<Vocabulary[]> {
    const phaseFilter = getPhaseVocabFilter(phase);

    const candidates = await this.prisma.vocabulary.findMany({
      where: {
        scopeKey: "GLOBAL",
        isActive: true,
        AND: [phaseFilter],
        userProgress: {
          none: { userId },
        },
      },
      orderBy: [{ frequencyRank: "asc" }, { createdAt: "asc" }],
      take: limit,
    });

    return candidates;
  }

  async getCardDetail(vocabularyId: string): Promise<VocabCardDetail | null> {
    const vocab = await this.prisma.vocabulary.findUnique({ where: { id: vocabularyId } });
    if (!vocab) return null;
    const { kanjiItems, wordFamily } = await this.kanjiService.getBreakdownAndFamily(vocab.id);
    return { vocab, kanjiItems, wordFamily };
  }

  async ensureEnrolledForLearning(
    userId: string,
    vocabularyId: string,
    now: Date = new Date(),
  ): Promise<void> {
    await this.prisma.userVocabulary.upsert({
      where: {
        userId_vocabularyId: { userId, vocabularyId },
      },
      create: {
        userId,
        vocabularyId,
        fsrsState: FsrsState.NEW,
        dueAt: now,
        isMasteredBySweep: false,
      },
      update: {},
    });
  }

  async markKnownSkip(userId: string, vocabularyId: string): Promise<void> {
    await this.prisma.userVocabulary.upsert({
      where: {
        userId_vocabularyId: { userId, vocabularyId },
      },
      create: {
        userId,
        vocabularyId,
        fsrsState: FsrsState.REVIEW,
        dueAt: null,
        isMasteredBySweep: true,
      },
      update: {
        fsrsState: FsrsState.REVIEW,
        dueAt: null,
        isMasteredBySweep: true,
      },
    });
  }
}
