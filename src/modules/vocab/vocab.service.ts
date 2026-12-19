import {
  FsrsState,
  JlptLevel,
  LearningPhase,
  VocabDomain,
  type Prisma,
  type PrismaClient,
  type Vocabulary,
} from "@prisma/client";
import { TtlLruCache } from "../../lib/cache.js";
import type { KanjiBreakdownItem, KanjiService, WordFamilyItem } from "../kanji/kanji.service.js";

export interface VocabCardDetail {
  vocab: Vocabulary;
  kanjiItems: KanjiBreakdownItem[];
  wordFamily: WordFamilyItem[];
}

interface CachedVocabBase {
  vocab: Vocabulary;
  kanjiIds: string[];
  kanjiItems: KanjiBreakdownItem[];
  wordFamily?: WordFamilyItem[];
}

export interface CardDetailOptions {
  /** Enforces multi-user isolation: prevents IDOR access to another user's private custom vocab */
  userId?: string;
  /** Only load related Word Family compounds when displayed (e.g. /vocab deck) */
  includeWordFamily?: boolean;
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
  // Immutable global vocabulary cards + Kanji breakdowns cached for 15 minutes (0ms card flips)
  private readonly globalCardCache = new TtlLruCache<string, CachedVocabBase>(2_000, 15 * 60_000);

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

    return this.prisma.vocabulary.findMany({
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
  }

  /**
   * Prefetches all cards + Kanji breakdowns for a Sweep/Vocab/Review session in 1 DB query.
   */
  async prefetchCards(vocabularyIds: string[]): Promise<void> {
    const missingIds = vocabularyIds.filter((id) => !this.globalCardCache.get(id));
    if (missingIds.length === 0) return;

    const rows = await this.prisma.vocabulary.findMany({
      where: {
        id: { in: missingIds },
        scopeKey: "GLOBAL",
      },
      include: {
        kanjiLinks: {
          orderBy: { position: "asc" },
          include: {
            kanji: {
              select: {
                id: true,
                character: true,
                hanViet: true,
                meaningVi: true,
                radicals: true,
                mnemonicVi: true,
              },
            },
          },
        },
      },
    });

    for (const row of rows) {
      const { kanjiLinks, ...vocab } = row;
      this.globalCardCache.set(vocab.id, {
        vocab,
        kanjiIds: kanjiLinks.map((l) => l.kanji.id),
        kanjiItems: kanjiLinks.map((l) => ({
          character: l.kanji.character,
          hanViet: l.kanji.hanViet,
          meaningVi: l.kanji.meaningVi,
          radicals: l.kanji.radicals,
          mnemonicVi: l.kanji.mnemonicVi,
        })),
      });
    }
  }

  async getCardDetail(
    vocabularyId: string,
    options: CardDetailOptions = {},
  ): Promise<VocabCardDetail | null> {
    const includeWordFamily = options.includeWordFamily ?? false;
    const cached = this.globalCardCache.get(vocabularyId);

    if (cached) {
      if (includeWordFamily && cached.wordFamily === undefined) {
        cached.wordFamily = await this.kanjiService.getWordFamilyByKanjiIds(
          vocabularyId,
          cached.kanjiIds,
        );
        this.globalCardCache.set(vocabularyId, cached);
      }

      return {
        vocab: cached.vocab,
        kanjiItems: cached.kanjiItems,
        wordFamily: includeWordFamily ? (cached.wordFamily ?? []) : [],
      };
    }

    const row = await this.prisma.vocabulary.findUnique({
      where: { id: vocabularyId },
      include: {
        kanjiLinks: {
          orderBy: { position: "asc" },
          include: {
            kanji: {
              select: {
                id: true,
                character: true,
                hanViet: true,
                meaningVi: true,
                radicals: true,
                mnemonicVi: true,
              },
            },
          },
        },
      },
    });

    if (!row) return null;

    // Anti-IDOR ownership guard for personal custom vocabulary
    if (row.ownerUserId != null && row.ownerUserId !== options.userId) {
      return null;
    }

    const { kanjiLinks, ...vocab } = row;
    const kanjiIds = kanjiLinks.map((l) => l.kanji.id);
    const kanjiItems: KanjiBreakdownItem[] = kanjiLinks.map((l) => ({
      character: l.kanji.character,
      hanViet: l.kanji.hanViet,
      meaningVi: l.kanji.meaningVi,
      radicals: l.kanji.radicals,
      mnemonicVi: l.kanji.mnemonicVi,
    }));

    const wordFamily = includeWordFamily
      ? await this.kanjiService.getWordFamilyByKanjiIds(vocab.id, kanjiIds)
      : [];

    if (vocab.scopeKey === "GLOBAL") {
      this.globalCardCache.set(vocab.id, {
        vocab,
        kanjiIds,
        kanjiItems,
        ...(includeWordFamily ? { wordFamily } : {}),
      });
    }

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
