---
name: kaiwa-ai-engineer
description: >-
  Guides implementing and tuning the Gemini 2.5 Flash multimodal AiProvider (text,
  Telegram voice OGG, and screenshot OCR), Zod-validated JSON prompts, AI quota
  enforcement, usage logging, and IT Software Engineer in Japan Kaiwa scenarios.
---

# Kaiwa AI Engineer

Use this skill when building `src/modules/ai/`, `src/modules/kaiwa/`, `src/modules/capture/`, or tuning prompts and IT Software Engineer in Japan scenarios.

## Core Principles

1. **Provider Abstraction:** All LLM/multimodal calls go through `AiProvider` (`GeminiAiProvider` by default). Never scatter raw Gemini SDK calls inside bot handlers.
2. **Strict JSON + Zod Validation:** Always configure `responseMimeType: "application/json"`, parse the response, and validate with Zod schemas before touching DB state. Retry at most once on malformed JSON.
3. **Quota & Cost Observability:** Before every AI call, verify today's count in `ai_usage_logs` (`usageDate` in `user.timezone`) is below `user.dailyAiQuota`. After every call, log `inputTokens`, `outputTokens`, `audioSeconds`, and `estimatedCostUsd`.
4. **Target Vocab Injection:** Every `KaiwaSession` must attempt to pull 2–3 `targetVocabIds` from the user's today-learned words or highest-`lapses` SRS words so vocabulary feeds directly into speaking practice.

## Step-by-Step Procedure

1. Read [it-japan-scenarios.md](./references/it-japan-scenarios.md) for the curated scenario catalog and exact Zod output shapes.
2. Keep Kaiwa prompts concise (pass only the current scenario brief, target words, and up to 4 prior turns) to keep latency under 2 seconds and monthly cost near \$0.
3. For Telegram voice messages (`.ogg` Opus), send bytes directly to Gemini 2.5 Flash multimodal input rather than adding a separate STT service; instruct Gemini to transcribe user speech faithfully before evaluating.
4. Ensure every `KaiwaSession` supports seamless fallback to `[💡 Gợi ý]` and `[🔘 Chọn nhanh]` (`GUIDED_CHOICES`) at any turn without breaking `turnNumber`.
5. On completion (`currentTurn >= maxTurns` or early finish), generate `recapJson` with `saveablePhrases[]` wired to 1-tap `[+ Lưu vào SRS]`.
