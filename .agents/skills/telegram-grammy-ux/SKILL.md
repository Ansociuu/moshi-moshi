---
name: telegram-grammy-ux
description: >-
  Guides implementing Telegram Bot handlers, inline keyboards, compact callback_data
  routing, HTML card formatting, Postgres session persistence, Telegram voice input,
  and file_id audio caching in grammY for Moshi Moshi 2.0.
---

# Telegram grammY UX & Audio Caching

Use this skill whenever building or modifying Telegram commands, inline button handlers, card templates, voice message handlers, or Edge TTS audio playback.

## Core Rules

1. **HTML Only (`parse_mode: "HTML"`):** Set HTML as default parse mode. Always escape user/AI/dictionary strings with `escapeHtml()` (`&`, `<`, `>`) before interpolation.
2. **Edit-in-Place Flows:** Multi-item flows (`/sweep`, `/vocab`, `/review`) MUST edit the existing bot message via `ctx.editMessageText` + `ctx.answerCallbackQuery()` instead of sending new messages per card.
3. **64-Byte `callback_data` Cap:** Telegram rejects any inline button whose `callback_data` exceeds 64 UTF-8 bytes. Follow [callback-protocol.md](./references/callback-protocol.md) strictly.
4. **Persistent `BotSession`:** Store current mode (`IDLE | ONBOARDING | IN_SWEEP | IN_VOCAB | IN_REVIEW | IN_KAIWA | IN_SHADOWING`) and active IDs in PostgreSQL `bot_sessions` so container restarts never break active buttons.
5. **Voice `file_id` Caching:** Never regenerate TTS audio if `vocab.audioFileId` or `vocab.exampleAudioFileId` already exists. After sending a newly synthesized voice buffer, persist the returned `msg.voice.file_id` immediately.

## Implementation Procedure

1. Read [callback-protocol.md](./references/callback-protocol.md) before adding new inline keyboards or message templates.
2. Always call `await ctx.answerCallbackQuery()` early in callback handlers (or pass brief toast text) so Telegram clears the button loading spinner.
3. Handle `message is not modified` gracefully in `editMessageText` wrappers.
4. When receiving `message:voice`, download the `.ogg` file via `await ctx.getFile()` → `https://api.telegram.org/file/bot<TOKEN>/<file_path>`, validate duration/size (`<= 60s` for Kaiwa/Shadowing), and route based on `ctx.session.mode`.
5. Keep Moshi Moshi's warm, concise, anti-guilt tone in all user-facing strings.
