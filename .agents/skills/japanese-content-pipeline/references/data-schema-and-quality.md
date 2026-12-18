# Data Seed Schema & Quality Standards

## 1. JSON Schema for `kanji.json`

```json
[
  {
    "character": "確",
    "hanViet": "XÁC",
    "meaningVi": "chắc chắn, xác thực",
    "onyomi": ["カク"],
    "kunyomi": ["たし.か", "たし.かめる"],
    "radicals": "石 (Thạch - đá) + 隺",
    "mnemonicVi": "Cứng như đá (石) ở trên cao → chắc chắn, xác thực.",
    "strokeCount": 15,
    "jlptLevel": "N3",
    "frequencyRank": 210
  }
]
```

## 2. JSON Schema for `vocab_*.json`

```json
[
  {
    "word": "確認",
    "reading": "かくにん",
    "romaji": "kakunin",
    "hanViet": "XÁC NHẬN",
    "meaningVi": "xác nhận, kiểm tra lại",
    "wordType": "Danh từ / する",
    "jlptLevel": "N3",
    "domain": "JLPT_CORE",
    "tags": ["office", "it_daily"],
    "registerNote": "Dùng rất phổ biến trong công sở IT Nhật (確認します / ご確認ください).",
    "exampleJp": "本番環境へ反映する前に、設定を確認してください。",
    "exampleReading": "ほんばんかんきょうへはんえいするまえに、せっていをかくにんしてください。",
    "exampleVi": "Trước khi áp dụng lên môi trường production, hãy kiểm tra lại cấu hình.",
    "nuanceNote": "Trang trọng vừa phải; dùng ご確認 khi nói với khách hàng hoặc cấp trên.",
    "frequencyRank": 120,
    "source": "jmdict_moshi_enriched"
  }
]
```

## 3. Formatting & Normalization Rules

- **Unicode NFC:** Normalize all Japanese and Vietnamese strings with `.normalize('NFC')` before writing to JSON or DB.
- **Deduplication Key:** Global catalog rows MUST set `scopeKey: "GLOBAL"` and `ownerUserId: null`. Personal user words MUST set `scopeKey: user.id` and `ownerUserId: user.id`. Never leave `scopeKey` empty.
- **Kana Readings:** `reading` must contain only Hiragana/Katakana (no Kanji, no Romaji, no parentheses).
- **Âm Hán Việt:** Uppercase Vietnamese without tone confusion (e.g., `XÁC NHẬN`, `TRIỂN KHAI`, `CHƯỚNG NGẠI`). For pure native Japanese words (`和語`, e.g., `とりまとめ`) or Katakana (`デプロイ`), `hanViet` may be `null`.
- **IT Katakana Words:** Include realistic Japanese pronunciation tips in `nuanceNote` (e.g., `デプロイ` = deploy, `切り戻し` = rollback).

## 4. QA Spot-Check Checklist

Before committing new seed data:
1. No duplicate `(scopeKey, word, reading)` tuples within JSON files.
2. Every `jlptLevel` matches `N5 | N4 | N3 | N2 | N1` and `domain` matches `JLPT_CORE | IT_SOFTWARE | JAPAN_LIFE | USER_CUSTOM`.
3. Every compound Kanji word has at least one linked `Kanji` record when Kanji characters exist in `kanji.json`.
4. Spot-check at least 10 random items per level for natural Vietnamese meanings (avoid literal machine-translated English-to-Vietnamese phrasing).
