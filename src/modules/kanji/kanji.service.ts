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

  async getBreakdownAndFamily(vocabularyId: string): Promise<{
    kanjiItems: KanjiBreakdownItem[];
    wordFamily: WordFamilyItem[];
  }> {
    const links = await this.prisma.vocabularyKanji.findMany({
      where: { vocabularyId },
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
    });

    const kanjiItems: KanjiBreakdownItem[] = links.map((l) => ({
      character: l.kanji.character,
      hanViet: l.kanji.hanViet,
      meaningVi: l.kanji.meaningVi,
      radicals: l.kanji.radicals,
      mnemonicVi: l.kanji.mnemonicVi,
    }));

    if (links.length === 0) {
      return { kanjiItems, wordFamily: [] };
    }

    const kanjiIds = links.map((l) => l.kanji.id);
    const related = await this.prisma.vocabulary.findMany({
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

    return { kanjiItems, wordFamily: related };
  }
}
