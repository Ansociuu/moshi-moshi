---
name: japanese-content-pipeline
description: >-
  Guides sourcing, enriching, validating, and idempotently seeding Japanese JLPT N5-N2
  vocabulary, Kanji with Vietnamese Han Viet readings, VocabularyKanji links, and IT
  Software Engineer in Japan glossaries into PostgreSQL via Prisma.
---

# Japanese Content Pipeline

Use this skill when creating or updating seed scripts, importing open Japanese dictionaries (JMdict / KANJIDIC2 / JLPT lists), or enriching vocabulary with Vietnamese meanings, Âm Hán Việt, and IT engineering examples.

## Core Principles

1. **No Manual Row-by-Row Entry:** Build automated offline enrichment scripts that output deterministic JSON files under `prisma/seed/data/`.
2. **Idempotent Seeding:** Always upsert `Kanji` by `character` and `Vocabulary` by `(scopeKey, word, reading)` with `scopeKey = "GLOBAL"` so re-running seeds never wipes user progress (`UserVocabulary`).
3. **Vietnamese Learner Optimization:** Every Kanji word must decompose into individual `Kanji` records (`VocabularyKanji`) with uppercase `hanViet` (e.g., `XÁC NHẬN`), `meaningVi`, and practical `exampleJp`/`exampleVi`.
4. **Licensing Hygiene:** Record dataset provenance in `vocabulary.source` (e.g., `jmdict_cc_by_sa_4`, `kanjidic2_cc_by_sa_4`, `moshi_it_curated`).

## Step-by-Step Procedure

1. Read [data-schema-and-quality.md](./references/data-schema-and-quality.md) for the exact JSON seed schemas and formatting conventions.
2. Place normalized JSON seed datasets in `prisma/seed/data/`:
   - `kanji.json`
   - `vocab_n5.json`, `vocab_n4.json`, `vocab_n3.json`, `vocab_n2.json`
   - `vocab_it_japan.json` (domain `IT_SOFTWARE` & `JAPAN_LIFE`)
3. Run enrichment validation (check required fields, non-empty `reading` in Hiragana/Katakana, valid `JlptLevel` enum, NFC Unicode normalization).
4. Execute `prisma/seed/seed.ts`:
   - Upsert `Kanji` batch first.
   - Upsert `Vocabulary` (`scopeKey: "GLOBAL"`, `ownerUserId: null`).
   - Extract Kanji characters (`[\u4e00-\u9faf\u3400-\u4dbf々]`) from `vocab.word` and upsert `VocabularyKanji` join rows with `position`.
5. Verify seeding by checking row counts per `jlptLevel` and `domain`, and confirming `VocabularyKanji` links resolve cleanly for compound words.
