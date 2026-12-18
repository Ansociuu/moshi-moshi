---
name: fsrs-scheduler-ops
description: >-
  Guides implementing ts-fsrs v5 spaced repetition scheduling, Triage Sweep pacing
  for the July 2027 JLPT N2 target, timezone-safe idempotent daily deliveries, and
  dual-mode Render Free / VPS Docker deployment and backup operations.
---

# FSRS, Scheduler & Operations

Use this skill when implementing or modifying `src/modules/srs/`, `src/modules/sweep/`, `src/modules/scheduler/`, `render.yaml`, `docker-compose.yml`, or operational scripts.

## Core Rules

1. **Use `ts-fsrs` Directly:** Never hand-roll fixed interval arrays (`D0, D+1, ...`). Map `UserVocabulary` fields (`fsrsState`, `dueAt`, `stability`, `difficulty`, `elapsedDays`, `scheduledDays`, `learningSteps`, `reps`, `lapses`, `lastReviewAt`) cleanly to and from `ts-fsrs` `Card` objects.
2. **Respect Review Caps & Anti-Backlog:** Always slice due reviews by `user.dailyReviewCap` (default 15). Never backfill missed daily deliveries into multiple packs.
3. **Never Hold DB Transactions Across External I/O:** Create `DailyDelivery` (`PENDING`) and `DailyDeliveryItem` inside a fast transaction, close the transaction, send Telegram/TTS/AI requests, then update `SENT` or `FAILED`.
4. **Local Timezone Catch-Up:** Compute `deliveryDate` in `user.timezone` and match `localHHMM >= scheduledTime && localHHMM <= "22:00"` so Render cold starts or brief restarts never drop a user's daily lesson.
5. **Dual-Mode Parity:** Scheduler execution (`scheduler.runTick()`) must be identical whether triggered by `node-cron` (VPS) or `POST /internal/cron/tick` (Render external cron).

## Implementation Procedure

1. Read [scheduler-invariants.md](./references/scheduler-invariants.md) for exact `ts-fsrs` mapping, timezone window math, retry logic, and backup commands.
2. Configure `ts-fsrs` with `request_retention: 0.9` (balanced for JLPT N2 retention without review overload) and short-term learning steps enabled.
3. In Sweep mode, sort candidate words by `(jlptLevel order matching learningPhase, frequencyRank ASC)` and exclude any `vocabularyId` already present in `user_vocabulary`.
4. Enforce `X-Cron-Secret` timing-safe comparison on `/internal/cron/tick`.
5. Test idempotency by calling `scheduler.runTick()` twice within the same local day and verifying zero duplicate `DailyDelivery` rows or Telegram messages.
