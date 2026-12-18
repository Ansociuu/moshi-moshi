# Moshi Moshi 2.0 — Kiến trúc Hệ thống & Kỹ thuật (System Architecture)

## 1. Quyết định Kiến trúc Cốt lõi

* **Phong cách kiến trúc:** **Modular Monolith** (một tiến trình Node.js duy nhất, phân tách module rõ theo nghiệp vụ).
* **Stack kỹ thuật:**
  * **Runtime & Language:** Node.js 24 LTS + TypeScript (strict mode).
  * **Telegram Framework:** `grammY` (nhẹ, type-safe, hỗ trợ tốt Webhook & Polling, dễ tích hợp session persistence).
  * **HTTP Server:** `Fastify` (chỉ phục vụ Webhook Telegram, `/health` và `/internal/cron/tick`).
  * **Database & ORM:** PostgreSQL 16 + Prisma 6.
  * **SRS Engine:** `ts-fsrs` (v5).
  * **AI & Multimodal (Text + Voice STT + Vision OCR):** Interface `AiProvider` — triển khai mặc định `GeminiAiProvider` (Gemini 2.5 Flash).
  * **Text-to-Speech (TTS):** Interface `TtsProvider` — triển khai mặc định `EdgeTtsProvider` (giọng `ja-JP-NanamiNeural` / `ja-JP-KeitaNeural`) + cache `file_id` trên Telegram.
* **Lý do bỏ NestJS so với v1:** NestJS mang lại nhiều decorator/DI boilerplate không cần thiết cho một Telegram Bot ít REST endpoint. Node + Fastify + grammY giảm ~50% lượng code thừa, khởi động nhanh (quan trọng khi cold-start trên Render Free) và tiêu thụ RAM rất thấp (~80–120 MB, vừa vặn trong giới hạn 512 MB RAM của Render Free).

---

## 2. Sơ đồ Kiến trúc Tổng quan

```mermaid
flowchart LR
    TG["Telegram Platform\n(Text / Voice .ogg / Photo / Callbacks)"]
    CRON_EXT["External Cron\n(cron-job.org / GitHub Actions)"]

    subgraph APP["Moshi Moshi App (Node 24 + Fastify + grammY)"]
        HTTP["Fastify HTTP\n/webhook, /health, /internal/cron/tick"]
        BOT["grammY Router & Session\n(Postgres BotSession)"]
        MODS["Domain Modules\nUsers | Vocab | Kanji | Sweep | SRS | Kaiwa | Capture | Progress"]
        SCH["Scheduler Engine\n(Timezone Window + Idempotency + Retry)"]
        AI_IF["AiProvider\n(Gemini 2.5 Flash)"]
        TTS_IF["TtsProvider\n(Edge TTS + file_id cache)"]
    end

    DB[("PostgreSQL 16\n(Neon Free / Local Docker)")]

    TG <-->|"Webhook (Render) hoặc Polling (VPS)"| HTTP
    HTTP --> BOT
    CRON_EXT -->|"POST /internal/cron/tick\n(X-Cron-Secret)"| HTTP
    BOT --> MODS
    SCH --> MODS
    MODS --> DB
    MODS --> AI_IF
    MODS --> TTS_IF
    SCH -->|"node-cron (chỉ bật ở VPS mode)"| SCH
```

---

## 3. Cấu trúc Thư mục Mã nguồn Mục tiêu

```text
Moshi_Moshi/
├── AGENTS.md                        # Workspace rules cho AI coding agent
├── .agents/skills/                  # 4 project skills chuyên biệt
├── .env.example                     # Biến môi trường mẫu (Render & VPS)
├── docker-compose.yml               # VPS / Local dev (Bot + Postgres 16)
├── render.yaml                      # Blueprint deploy Render Free (Webhook)
├── prisma/
│   ├── schema.prisma                # Canonical DB schema (12 models, 14 enums)
│   ├── migrations/                  # Prisma migrations
│   └── seed/                        # JSON data & seed script idempotent
├── docs/                            # Tài liệu thiết kế 2.0 & archive_v1
└── src/
    ├── main.ts                      # Entry point: boot Fastify + grammY (polling/webhook) + cron
    ├── config/
    │   └── env.ts                   # Validate env bằng Zod ngay khi khởi động
    ├── db/
    │   ├── prisma.ts                # Singleton PrismaClient
    │   └── grammy-session.ts        # Postgres adapter cho bảng bot_sessions
    ├── bot/
    │   ├── bot.ts                   # Khởi tạo grammY, parse_mode HTML, error boundary
    │   ├── keyboards.ts             # Builder cho inline keyboard & callback_data
    │   ├── templates.ts             # Format thẻ HTML theo giọng điệu Moshi Moshi
    │   └── handlers/                # Commands (/start, /sweep, /vocab, /review, /kaiwa, /shadow, /roadmap, /settings) + Voice/Photo/Text capture
    └── modules/
        ├── users/                   # User profile, phase, preferences, roadmap stats
        ├── vocab/                   # Query từ mới theo phase, personal capture save
        ├── kanji/                   # Bóc tách Kanji, Âm Hán Việt, từ ghép họ hàng
        ├── sweep/                   # Triage Sweep queue & đánh dấu mastered
        ├── srs/                     # Wrapper ts-fsrs, quiz selector, review logging
        ├── kaiwa/                   # Session state machine, turn handling, shadowing, recap
        ├── capture/                 # Phân tích text/photo gửi tự do 24/7
        ├── scheduler/               # Timezone matching, daily delivery idempotency, retry
        ├── progress/                # Thống kê JLPT N5->N2, Weekly Digest
        ├── ai/                      # AiProvider interface + GeminiAiProvider + quota/usage logger
        └── audio/                   # TtsProvider interface + EdgeTtsProvider + Telegram file_id cache
```

---

## 4. Thiết kế các Interface & Module Trọng yếu

### 4.1. `AiProvider` & Kiểm soát Chi phí (`src/modules/ai/`)
Tất cả tính năng AI đi qua 1 interface duy nhất để không phụ thuộc cứng vào một nhà cung cấp:

```typescript
export interface AiProvider {
  generateKaiwaOpening(input: KaiwaOpeningInput): Promise<AiResult<KaiwaOpeningOutput>>;
  evaluateKaiwaTurn(input: KaiwaTurnInput): Promise<AiResult<KaiwaTurnOutput>>;
  generateKaiwaRecap(input: KaiwaRecapInput): Promise<AiResult<KaiwaRecapOutput>>;
  evaluateShadowing(input: ShadowingInput): Promise<AiResult<ShadowingOutput>>;
  analyzeCapture(input: CaptureInput): Promise<AiResult<CaptureOutput>>;
}
```

* Mọi hàm trả về `AiResult<T>` gồm `{ data: T, usage: { inputTokens, outputTokens, audioSeconds?, estimatedCostUsd, model } }`.
* **Quota Guardrail:** Trước khi gọi AI, kiểm tra số lượt gọi trong ngày của `userId` trên bảng `ai_usage_logs` (`COUNT(*) WHERE user_id = ? AND usage_date = local_date`). Nếu đạt `user.dailyAiQuota`, chặn gọi AI và gợi ý dùng tính năng không tốn AI (SRS Review / Sweep / Guided choices).
* **Log bắt buộc:** Sau mỗi lần gọi AI thành công, ghi ngay 1 dòng vào `ai_usage_logs` để theo dõi chính xác chi phí thực tế theo ngày/tháng.

### 4.2. `TtsProvider` & Cơ chế Cache `file_id` Telegram (`src/modules/audio/`)
* Telegram cho phép gửi lại file âm thanh bằng `file_id` (chuỗi string ngắn) miễn phí vĩnh viễn và tốc độ tức thì.
* **Luồng phát âm thanh cho 1 từ (`speakWord(chatId, vocab)`):**
  1. Kiểm tra `vocab.audioFileId != null` → Nếu có, gọi `bot.api.sendVoice(chatId, vocab.audioFileId)` (0 ms tạo audio, 0 chi phí!).
  2. Nếu chưa có: gọi `EdgeTtsProvider.synthesize(vocab.reading, voice)` ra buffer `.mp3`/`.ogg` → gửi lên Telegram bằng `InputFile` → lấy `msg.voice.file_id` trả về từ Telegram API → lưu vào `vocabulary.audio_file_id`.
* Cơ chế này giúp kho 5.000 từ chỉ cần tổng hợp giọng nói đúng 1 lần cho toàn bộ hệ thống (dùng chung cho cả nhiều người dùng sau này).

### 4.3. Giao diện Telegram & `BotSession` Persistence
* **Standard `parse_mode: "HTML"`:** An toàn và dễ escape hơn MarkdownV2 (chỉ cần escape `<`, `>`, `&`).
* **Edit-in-place Card Pattern:** Các luồng nhiều bước (Sweep, Daily Vocab 1/10, SRS Review) **sửa nội dung tin nhắn hiện tại** qua `ctx.editMessageText` thay vì gửi tin mới, giúp khung chat gọn sạch.
* **Session bền vững (`bot_sessions`):**
  * Lưu mode hiện tại của người dùng: `IDLE | IN_SWEEP | IN_REVIEW | IN_KAIWA | IN_SHADOWING | ONBOARDING` kèm ID phiên đang chạy (`activeDeliveryId`, `activeKaiwaSessionId`, `currentCardIndex`).
  * Khi container restart trên Render/VPS, người học bấm tiếp nút vẫn hoạt động bình thường không bị đứt mạch.
* **Giới hạn `callback_data` <= 64 bytes:** Telegram giới hạn cứng 64 bytes cho mỗi nút bấm inline. Dùng prefix ngắn + UUID không dấu gạch ngang (32 ký tự) hoặc short index trong session (xem chi tiết tại skill `telegram-grammy-ux`).

---

## 5. Kiến trúc Scheduler, Timezone & Idempotency

### 5.1. Tại sao bản v1 dễ mất bài & cách bản 2.0 xử lý
Bản v1 chỉ nói "kiểm tra giờ phù hợp" — nếu server ngủ hoặc restart đúng lúc `08:00`, bài học ngày hôm đó bị bỏ lỡ.
Moshi Moshi 2.0 dùng **Catch-up Window theo Local Date**:
1. Tính thời gian hiện tại ở `user.timezone` (dùng `Intl.DateTimeFormat` hoặc `luxon`): ra `localDate` (`YYYY-MM-DD`) và `localHHMM` (`HH:mm`).
2. User đủ điều kiện nhận bài sáng nếu:
   * `localHHMM >= user.dailyVocabTime` **VÀ** `localHHMM <= "22:00"` (không gửi bài sáng lúc nửa đêm nếu vừa bật bot).
   * **VÀ** chưa có bản ghi trong `daily_deliveries` với `(userId, deliveryType, localDate)`.
3. Chống gửi trùng tuyệt đối bằng ràng buộc DB: `@@unique([userId, deliveryType, deliveryDate])`.

### 5.2. Tách Transaction & Gọi API Ngoài (Critical Invariant)
**Tuyệt đối không giữ transaction PostgreSQL mở trong khi gọi Telegram API, Gemini API hoặc Edge TTS.**

Luồng chuẩn cho một `DailyDelivery`:
1. **Bước DB (Tx ngắn < 20ms):** Chọn từ vựng/nội dung → `INSERT` vào `daily_deliveries` (`transportStatus = PENDING`) và `daily_delivery_items` (hoặc tạo `KaiwaSession`). Nếu trùng unique key → bỏ qua.
2. **Bước I/O ngoài (Không nằm trong DB tx):** Chuẩn bị audio/text → gọi `bot.api.sendMessage(...)`.
3. **Bước DB cập nhật kết quả:**
   * Nếu gửi OK: `UPDATE daily_deliveries SET transport_status = 'SENT', telegram_message_id = ?, sent_at = NOW()`.
   * Nếu lỗi mạng/Telegram 429/5xx: `UPDATE daily_deliveries SET transport_status = 'FAILED', retry_count = retry_count + 1, last_error = ?`.
4. **Retry:** Ở lần tick tiếp theo của Scheduler, quét các bản ghi `transport_status = 'FAILED'` của `deliveryDate = hôm nay` có `retry_count < 3` và gửi lại **cùng danh sách item đã chọn ở Bước 1** (không chọn lại từ mới).

---

## 6. Bảo mật & Chế độ Chạy Kép (Render vs VPS)

* **`BOT_MODE=webhook` (Render Free):**
  * Fastify mở `POST /telegram/webhook`, xác thực header `X-Telegram-Bot-Api-Secret-Token === env.WEBHOOK_SECRET`.
  * External cron gọi `POST /internal/cron/tick`, xác thực header `X-Cron-Secret === env.CRON_SECRET`.
  * Endpoint `GET /health` trả về `200 OK` + kiểm tra kết nối DB (`SELECT 1`).
* **`BOT_MODE=polling` (VPS Docker / Local Dev):**
  * grammY tự long-polling (gỡ webhook cũ khi boot nếu chuyển từ Render sang VPS).
  * `node-cron` chạy nội bộ mỗi 5 phút gọi thẳng hàm `scheduler.runTick()`.
* **Quyền riêng tư & An toàn:**
  * Không bao giờ log `BOT_TOKEN`, `GEMINI_API_KEY`, `DATABASE_URL`, `CRON_SECRET`.
  * Cho phép `/delete_me` xóa toàn bộ dữ liệu học tập của user theo `onDelete: Cascade`.
