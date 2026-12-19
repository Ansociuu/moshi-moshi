import dotenv from "dotenv";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { PrismaClient } from "@prisma/client";
import { extractUniqueKanjiInOrder, loadAndValidateSeedData } from "./validate-seed.js";

dotenv.config({ path: ".env.local", quiet: true });
dotenv.config({ path: ".env", quiet: true });

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const prisma = new PrismaClient();

async function main(): Promise<void> {
  const dataDir = path.join(__dirname, "data");
  const { kanji, vocab, missingKanji } = loadAndValidateSeedData(dataDir);

  if (missingKanji.length > 0) {
    throw new Error(`Missing Kanji definitions in kanji.json: ${missingKanji.join(", ")}`);
  }

  console.log(`Seeding ${kanji.length} Kanji and ${vocab.length} Vocabulary records...`);

  const kanjiIdByChar = new Map<string, string>();
  for (const k of kanji) {
    const upserted = await prisma.kanji.upsert({
      where: { character: k.character },
      create: {
        character: k.character,
        hanViet: k.hanViet,
        meaningVi: k.meaningVi,
        onyomi: k.onyomi,
        kunyomi: k.kunyomi,
        radicals: k.radicals ?? null,
        mnemonicVi: k.mnemonicVi ?? null,
        strokeCount: k.strokeCount ?? null,
        jlptLevel: k.jlptLevel,
        frequencyRank: k.frequencyRank ?? null,
      },
      update: {
        hanViet: k.hanViet,
        meaningVi: k.meaningVi,
        onyomi: k.onyomi,
        kunyomi: k.kunyomi,
        radicals: k.radicals ?? null,
        mnemonicVi: k.mnemonicVi ?? null,
        strokeCount: k.strokeCount ?? null,
        jlptLevel: k.jlptLevel,
        frequencyRank: k.frequencyRank ?? null,
      },
      select: { id: true, character: true },
    });
    kanjiIdByChar.set(upserted.character, upserted.id);
  }

  let linkedCount = 0;
  for (const v of vocab) {
    const upsertedVocab = await prisma.vocabulary.upsert({
      where: {
        scopeKey_word_reading: {
          scopeKey: "GLOBAL",
          word: v.word,
          reading: v.reading,
        },
      },
      create: {
        scopeKey: "GLOBAL",
        word: v.word,
        reading: v.reading,
        romaji: v.romaji ?? null,
        hanViet: v.hanViet ?? null,
        meaningVi: v.meaningVi,
        wordType: v.wordType ?? null,
        jlptLevel: v.jlptLevel,
        domain: v.domain,
        tags: v.tags,
        registerNote: v.registerNote ?? null,
        exampleJp: v.exampleJp ?? null,
        exampleReading: v.exampleReading ?? null,
        exampleVi: v.exampleVi ?? null,
        nuanceNote: v.nuanceNote ?? null,
        frequencyRank: v.frequencyRank ?? null,
        source: v.source,
        ownerUserId: null,
        isActive: true,
      },
      update: {
        romaji: v.romaji ?? null,
        hanViet: v.hanViet ?? null,
        meaningVi: v.meaningVi,
        wordType: v.wordType ?? null,
        jlptLevel: v.jlptLevel,
        domain: v.domain,
        tags: v.tags,
        registerNote: v.registerNote ?? null,
        exampleJp: v.exampleJp ?? null,
        exampleReading: v.exampleReading ?? null,
        exampleVi: v.exampleVi ?? null,
        nuanceNote: v.nuanceNote ?? null,
        frequencyRank: v.frequencyRank ?? null,
        source: v.source,
        isActive: true,
      },
      select: { id: true },
    });

    const chars = extractUniqueKanjiInOrder(v.word);
    for (let position = 0; position < chars.length; position += 1) {
      const ch = chars[position];
      if (!ch) continue;
      const kanjiId = kanjiIdByChar.get(ch);
      if (!kanjiId) continue;

      await prisma.vocabularyKanji.upsert({
        where: {
          vocabularyId_kanjiId: {
            vocabularyId: upsertedVocab.id,
            kanjiId,
          },
        },
        create: {
          vocabularyId: upsertedVocab.id,
          kanjiId,
          position,
        },
        update: {
          position,
        },
      });
      linkedCount += 1;
    }
  }

  const byLevel = await prisma.vocabulary.groupBy({
    by: ["jlptLevel", "domain"],
    where: { scopeKey: "GLOBAL" },
    _count: { _all: true },
  });

  console.log(`Seed complete! Kanji=${kanji.length}, Vocab=${vocab.length}, Links=${linkedCount}`);
  console.table(
    byLevel.map((r) => ({
      level: r.jlptLevel,
      domain: r.domain,
      count: r._count._all,
    })),
  );
}

main()
  .catch((err) => {
    console.error("Seed failed:", err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
