import fs from "node:fs";
import path from "node:path";
import { z } from "zod";

const JLPT_LEVELS = ["N5", "N4", "N3", "N2", "N1"] as const;
const VOCAB_DOMAINS = ["JLPT_CORE", "IT_SOFTWARE", "JAPAN_LIFE", "USER_CUSTOM"] as const;

export const KANJI_CHAR_REGEX = /[\u4e00-\u9faf\u3400-\u4dbf]/g;
const KANA_ONLY_REGEX = /^[\u3040-\u309f\u30a0-\u30ffー・]+$/;

export const KanjiSeedSchema = z.object({
  character: z
    .string()
    .length(1)
    .regex(/^[\u4e00-\u9faf\u3400-\u4dbf]$/, "Must be a single Kanji character"),
  hanViet: z.string().min(1),
  meaningVi: z.string().min(1),
  onyomi: z.array(z.string()),
  kunyomi: z.array(z.string()),
  radicals: z.string().nullable().optional(),
  mnemonicVi: z.string().nullable().optional(),
  strokeCount: z.number().int().positive().nullable().optional(),
  jlptLevel: z.enum(JLPT_LEVELS),
  frequencyRank: z.number().int().positive().nullable().optional(),
});

export const VocabSeedSchema = z.object({
  word: z.string().min(1),
  reading: z.string().min(1).regex(KANA_ONLY_REGEX, "Reading must be Kana only"),
  romaji: z.string().nullable().optional(),
  hanViet: z.string().nullable().optional(),
  meaningVi: z.string().min(1),
  wordType: z.string().nullable().optional(),
  jlptLevel: z.enum(JLPT_LEVELS),
  domain: z.enum(VOCAB_DOMAINS),
  tags: z.array(z.string()).default([]),
  registerNote: z.string().nullable().optional(),
  exampleJp: z.string().nullable().optional(),
  exampleReading: z.string().nullable().optional(),
  exampleVi: z.string().nullable().optional(),
  nuanceNote: z.string().nullable().optional(),
  frequencyRank: z.number().int().positive().nullable().optional(),
  source: z.string().min(1),
});

export type KanjiSeedItem = z.infer<typeof KanjiSeedSchema>;
export type VocabSeedItem = z.infer<typeof VocabSeedSchema>;

export const VOCAB_SEED_FILES = [
  "vocab_n5.json",
  "vocab_n4.json",
  "vocab_n3.json",
  "vocab_n2.json",
  "vocab_it_japan.json",
] as const;

export function extractUniqueKanjiInOrder(word: string): string[] {
  const matches = word.normalize("NFC").match(KANJI_CHAR_REGEX) ?? [];
  const seen = new Set<string>();
  const ordered: string[] = [];
  for (const ch of matches) {
    if (!seen.has(ch)) {
      seen.add(ch);
      ordered.push(ch);
    }
  }
  return ordered;
}

export function loadAndValidateSeedData(dataDir: string): {
  kanji: KanjiSeedItem[];
  vocab: VocabSeedItem[];
  missingKanji: string[];
} {
  const kanjiRaw = JSON.parse(
    fs.readFileSync(path.join(dataDir, "kanji.json"), "utf8"),
  ) as unknown;
  const kanji = z.array(KanjiSeedSchema).parse(kanjiRaw).map((k) => ({
    ...k,
    character: k.character.normalize("NFC"),
    hanViet: k.hanViet.normalize("NFC").trim().toUpperCase(),
    meaningVi: k.meaningVi.normalize("NFC").trim(),
    radicals: k.radicals?.normalize("NFC").trim() ?? null,
    mnemonicVi: k.mnemonicVi?.normalize("NFC").trim() ?? null,
  }));

  const kanjiSet = new Set<string>();
  for (const k of kanji) {
    if (kanjiSet.has(k.character)) {
      throw new Error(`Duplicate Kanji in kanji.json: ${k.character}`);
    }
    kanjiSet.add(k.character);
  }

  const vocab: VocabSeedItem[] = [];
  const vocabKeys = new Set<string>();

  for (const filename of VOCAB_SEED_FILES) {
    const filePath = path.join(dataDir, filename);
    const raw = JSON.parse(fs.readFileSync(filePath, "utf8")) as unknown;
    const parsed = z.array(VocabSeedSchema).parse(raw);

    for (const item of parsed) {
      const normalized: VocabSeedItem = {
        ...item,
        word: item.word.normalize("NFC").trim(),
        reading: item.reading.normalize("NFC").trim(),
        romaji: item.romaji?.normalize("NFC").trim() ?? null,
        hanViet: item.hanViet ? item.hanViet.normalize("NFC").trim().toUpperCase() : null,
        meaningVi: item.meaningVi.normalize("NFC").trim(),
        wordType: item.wordType?.normalize("NFC").trim() ?? null,
        registerNote: item.registerNote?.normalize("NFC").trim() ?? null,
        exampleJp: item.exampleJp?.normalize("NFC").trim() ?? null,
        exampleReading: item.exampleReading?.normalize("NFC").trim() ?? null,
        exampleVi: item.exampleVi?.normalize("NFC").trim() ?? null,
        nuanceNote: item.nuanceNote?.normalize("NFC").trim() ?? null,
      };
      const key = `${normalized.word}::${normalized.reading}`;
      if (vocabKeys.has(key)) {
        throw new Error(`Duplicate vocab (${key}) in ${filename}`);
      }
      vocabKeys.add(key);
      vocab.push(normalized);
    }
  }

  const missingKanjiSet = new Set<string>();
  for (const v of vocab) {
    for (const ch of extractUniqueKanjiInOrder(v.word)) {
      if (!kanjiSet.has(ch)) {
        missingKanjiSet.add(ch);
      }
    }
  }

  return {
    kanji,
    vocab,
    missingKanji: [...missingKanjiSet],
  };
}
