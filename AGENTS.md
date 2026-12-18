# Moshi Moshi 2.0 — Workspace Engineering Rules (`AGENTS.md`)

> **Brand:** Moshi Moshi (もしもし) · *毎日少しずつ – Mỗi ngày một chút.*  
> **Primary Mission:** Personal-first, multi-user-ready Japanese learning Telegram bot supporting the journey **N3 → JLPT N2 (July 2027) → IT Software Engineer in Japan (January 2028)**.

---

## 1. Architecture & Tech Stack Guardrails
- **Architecture:** Modular Monolith (`src/modules/*`). **Do NOT introduce NestJS, microservices, Redis, or Kafka.**
- **Stack:** Node 24 LTS, TypeScript (`strict: true`), `grammY`, `Fastify`, `Prisma 6`, PostgreSQL 16, `ts-fsrs`, `Zod`, Gemini 2.5 Flash (`AiProvider`), Edge TTS (`TtsProvider`).
- **Dual-Mode Hosting:** Every feature MUST work seamlessly in both `BOT_MODE=webhook` (Render Free + external `POST /internal/cron/tick` with `X-Cron-Secret`) and `BOT_MODE=polling` (VPS Docker + `node-cron`). Never bind core logic to one hosting mode.
- **Database Schema Authority:** [prisma/schema.prisma](./prisma/schema.prisma) is the single source of truth. Run `npx prisma validate` after every schema edit. Always target **Prisma 6** conventions.

## 2. Product & Pedagogical Invariants
- **Multi-User Isolation:** Even though the initial user is the owner, ALWAYS scope every query, delivery, FSRS state, Kaiwa session, AI quota, and custom vocab (`ownerUserId`) by `userId`.
- **Anti-Guilt & Anti-Backlog:** NEVER accumulate missed days into extra daily deliveries, and NEVER generate scolding or guilt-inducing Vietnamese/Japanese copy. Cap overdue reviews using `user.dailyReviewCap`.
- **Kanji + Âm Hán Việt First:** Japanese vocabulary cards MUST surface Kanji breakdown with Vietnamese `hanViet` readings and hide `romaji` by default (`user.showRomaji === false`).
- **Voice-first Micro-Kaiwa:** Keep sessions short (`maxTurns = 4`), inject 2–3 `targetVocabIds` from the user's recent/weak SRS words, support Telegram `.ogg` voice + text + `[Gợi ý]` / `[Chọn nhanh]` fallbacks, and end with a concise Recap Card + 1-tap SRS save.

## 3. Critical Engineering Invariants
- **No Long Transactions:** NEVER hold a PostgreSQL transaction open while calling Telegram Bot API, Gemini API, or Edge TTS. Persist `PENDING` records in a short tx, execute external I/O, then update status/error in a separate query.
- **Timezone & Idempotency:** Compute `deliveryDate` in `user.timezone` (never UTC). Use catch-up window (`localHHMM >= scheduledTime && localHHMM <= "22:00"`) and rely on `@@unique([userId, deliveryType, deliveryDate])`. Retries (`retryCount < 3`) MUST reuse the exact existing `DailyDeliveryItem` rows.
- **Telegram UX Standards:**
  - Always use `parse_mode: "HTML"` (escape `<`, `>`, `&`) — never unescaped MarkdownV2.
  - Prefer **edit-in-place** (`editMessageText`) for multi-card flows (Sweep, Daily Vocab, SRS Review) to avoid spamming chat.
  - Keep every `callback_data` string **<= 64 bytes**.
  - Persist grammY conversation/UI state in PostgreSQL `bot_sessions` (no in-memory-only session state).
- **TTS & AI Cost Guardrails:**
  - Always cache Telegram `audioFileId` / `exampleAudioFileId` on `Vocabulary` so repeated plays cost \$0.
  - Validate every Gemini JSON output with Zod, check `user.dailyAiQuota` before calling `AiProvider`, and record every call in `ai_usage_logs`.
- **Secrets:** Never commit or log `BOT_TOKEN`, `GEMINI_API_KEY`, `DATABASE_URL`, `WEBHOOK_SECRET`, or `CRON_SECRET`.

## 4. Workspace Skills Reference

Activate the relevant skill under `.agents/skills/` before executing specialized work:

| Skill | When to Activate |
| :--- | :--- |
| `japanese-content-pipeline` | Sourcing, enriching, validating, or seeding JLPT N5–N2 vocab, Kanji + Âm Hán Việt, `VocabularyKanji`, or IT Japan terms. |
| `telegram-grammy-ux` | Building grammY handlers, inline keyboards, `callback_data` parsers, HTML cards, voice handling, or `file_id` audio caching. |
| `kaiwa-ai-engineer` | Implementing/tuning `AiProvider` (Gemini 2.5 Flash), Voice/Vision prompts, Zod schemas, IT Japan scenarios, or AI quota logging. |
| `fsrs-scheduler-ops` | Implementing `ts-fsrs` scheduling, Sweep Triage pacing, timezone catch-up scheduler, Render/VPS deployment, or Postgres backups. |

## 5. Git & CI/CD Guardrails
- **Branching & Commits:** Use GitHub Flow (`main` always deployable; create short-lived `feat/*`, `fix/*`, `docs/*`, `chore/*` branches for new steps) and Conventional Commits (`feat(srs): ...`, `fix(scheduler): ...`).
- **Portable Links Only:** Never commit machine-local paths (`file://` URIs or OS-specific absolute drive/home paths) in tracked Markdown or config files; always use repository-relative paths.
- **Keep CI Green:** Every PR/push to `main` runs `.github/workflows/ci.yml` (`prisma validate`, and once `package.json` exists: `typecheck`, `lint`, `test`, `build`, plus `Dockerfile` build check). Never commit `.env` files, audio dumps, or `.sql` backups.
