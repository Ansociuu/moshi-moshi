import type { PrismaClient } from "@prisma/client";

export interface KanjiBreakdownItem {
  character: string;
  hanViet: string;
  meaningVi: string;
  radicals: string | null;
  mnemonicVi: string | null;
}

export interface WordFamilyItem {
  word: string;
  reading: string;
  hanViet: string | null;
  meaningVi: string;
}

export class KanjiService {
  constructor(private readonly prisma: PrismaClient) {}

  async getWordFamilyByKanjiIds(
    vocabularyId: string,
    kanjiIds: string[],
  ): Promise<WordFamilyItem[]> {
    if (kanjiIds.length === 0) return [];

    return this.prisma.vocabulary.findMany({
      where: {
        id: { not: vocabularyId },
        scopeKey: "GLOBAL",
        isActive: true,
        kanjiLinks: {
          some: {
            kanjiId: { in: kanjiIds },
          },
        },
      },
      orderBy: [{ frequencyRank: "asc" }, { createdAt: "asc" }],
      take: 3,
      select: {
        word: true,
        reading: true,
        hanViet: true,
        meaningVi: true,
      },
    });
  }
}
