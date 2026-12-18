# Scheduler Invariants, FSRS Mapping & Ops Runbook

## 1. `ts-fsrs` <-> `UserVocabulary` Field Mapping

| `ts-fsrs` `Card` field | `UserVocabulary` column | Notes |
| :--- | :--- | :--- |
| `state` (`0..3`) | `fsrsState` (`NEW, LEARNING, REVIEW, RELEARNING`) | Explicit bi-directional enum mapper |
| `due` | `dueAt` | Stored in UTC `DateTime` |
| `stability` | `stability` | Float |
| `difficulty` | `difficulty` | Float |
| `elapsed_days` | `elapsedDays` | Int (maintained for `ts-fsrs` compatibility) |
| `scheduled_days` | `scheduledDays` | Int |
| `learning_steps` | `learningSteps` | Int (`ts-fsrs` v5 step counter) |
| `reps` | `reps` | Int |
| `lapses` | `lapses` | Int (use `lapses DESC` to pick weak words for Kaiwa!) |
| `last_review` | `lastReviewAt` | Nullable UTC `DateTime` |

Always write a corresponding `ReviewLog` row inside the same Prisma transaction that updates `UserVocabulary`.

## 2. Timezone & Catch-Up Window Algorithm

```text
Given user with (timezone, dailyVocabTime, dailyKaiwaTime):
1. Format `now` in `user.timezone` -> `localDateStr` ("YYYY-MM-DD") and `localHHMM` ("HH:mm").
2. Convert `localDateStr` to UTC midnight Date (`new Date(localDateStr + "T00:00:00.000Z")`) for `@db.Date` comparison.
3. Vocab/Sweep due if: localHHMM >= user.dailyVocabTime AND localHHMM <= "22:00".
4. Kaiwa due if:       localHHMM >= user.dailyKaiwaTime AND localHHMM <= "23:30".
5. Attempt `INSERT` into `daily_deliveries` (`transportStatus = PENDING`).
   - Catch Prisma P2002 (unique constraint violation) -> delivery already handled today -> skip cleanly.
6. Also query `daily_deliveries` where:
   `deliveryDate = todayLocalDate AND transportStatus = 'FAILED' AND retryCount < 3`
   and resend their existing `items` without generating new items.
```

## 3. Dual-Mode Trigger Behavior

| Mode | `BOT_MODE` | Cron Mechanism | Startup Side-Effect |
| :--- | :--- | :--- | :--- |
| **Render Free** | `webhook` | External `POST /internal/cron/tick` every 10m with `X-Cron-Secret` | Calls `bot.api.setWebhook(WEBHOOK_URL, { secret_token: WEBHOOK_SECRET })` |
| **VPS Docker / Local** | `polling` | Internal `node-cron` (`*/5 * * * *`) | Calls `bot.api.deleteWebhook()` then `bot.start()` |

## 4. PostgreSQL Backup & Restore Runbook (VPS)

- **Backup:**
  `docker exec moshi_postgres pg_dump -U moshi -d moshi_moshi | gzip > /backups/moshi_$(date +%F).sql.gz`
- **Restore verify (monthly drill):**
  `gunzip -c /backups/moshi_latest.sql.gz | docker exec -i moshi_postgres psql -U moshi -d moshi_moshi_test`
