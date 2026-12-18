# Moshi Moshi 2.0 — Lộ trình Thực thi & Ma trận Kiểm thử (Roadmap & Acceptance Tests)

## 1. Lộ trình Xây dựng 4 Giai đoạn

| Giai đoạn | Mục tiêu & Đầu việc chính | Đầu ra có thể dùng ngay |
| :--- | :--- | :--- |
| **Bước 1: Foundation + Sweep + Vocab/Kanji + FSRS + Audio** | - Setup TypeScript + Fastify + grammY + Prisma 6 + Postgres.<br>- Xây pipeline nạp dữ liệu mở N5–N2 + Kanji Âm Hán Việt + gói IT cơ bản.<br>- Triển khai `/start`, `/settings`, `/roadmap`, **Chế độ Triage Sweep (`/sweep`)**, **Daily Vocab Deck** (edit-in-place), **Ôn tập `ts-fsrs`** (cap 15 thẻ/phiên), **Edge TTS + `file_id` cache**, và **Scheduler** hỗ trợ cả `node-cron` + `/internal/cron/tick`. | Bạn bắt đầu quét lỗ hổng **N5 → N4** ngay từ tuần 1 và ôn FSRS hằng ngày. |
| **Bước 2: AI Voice-first Micro-Kaiwa + Shadowing** | - Triển khai `AiProvider` (`GeminiAiProvider`) với Zod schema validation & `ai_usage_logs`.<br>- Xây luồng `/kaiwa`: tự gài 2–3 từ vừa học hoặc hay sai, hỗ trợ **Voice `.ogg` + Text**, nút `[💡 Gợi ý]` & `[🔘 Chọn nhanh]`, Recap Card kèm nút `[+ Lưu cụm hay vào SRS]`.<br>- Xây luồng `/shadow` 1 phút cho các câu IT Standup & công sở Nhật. | Luyện phản xạ nói mỗi tối 20:00 bằng giọng nói thật ngay trên Telegram. |
| **Bước 3: Personal Capture 24/7 + Weekly Digest** | - Xử lý tin nhắn text/ảnh gửi tự do ngoài phiên học qua `analyzeCapture` (OCR + giải thích Kanji Hán Việt + ngữ pháp + nút lưu SRS).<br>- Gửi báo cáo nhẹ Chủ nhật hằng tuần (`WEEKLY_DIGEST`) + đếm ngược JLPT N2 (`07/2027`). | Gặp từ/câu/ảnh tiếng Nhật bất kỳ lúc làm việc đều tra và lưu vào SRS trong 3 giây. |
| **Bước 4: Hardening, Deploy Kép & Multi-user Readiness** | - Test tải & cold-start trên Render Free + Neon DB.<br>- Hoàn thiện Docker Compose cho VPS, backup script, `/delete_me`, admin stats cơ bản.<br>- Chuẩn hóa tài liệu mở cho người dùng khác test thử (Onboarding + Quota). | Bot chạy ổn định 24/7 và sẵn sàng mở rộng cho người dùng khác. |

---

## 2. Ma trận Kiểm thử Nghiệm thu (Acceptance Tests)

| ID | Phân hệ | Kịch bản kiểm thử | Kết quả mong đợi |
| :--- | :--- | :--- | :--- |
| **TC-01** | Onboarding | Người dùng mới gõ `/start` | Tạo `User` với `learningPhase = SWEEP_N5_N4`, `timezone = Asia/Ho_Chi_Minh`, `showRomaji = false`. |
| **TC-02** | Sweep | Trong `/sweep`, bấm `[✅ Biết chắc]` | Tạo `UserVocabulary` với `isMasteredBySweep = true`, từ không xuất hiện lại trong Sweep hay hàng đợi ôn ngày. |
| **TC-03** | Sweep | Trong `/sweep`, bấm `[📌 Cần ôn]` | Tạo `UserVocabulary` với `fsrsState = NEW`, `dueAt <= now()`, có mặt trong phiên học/ôn FSRS. |
| **TC-04** | Vocab Card | Xem thẻ từ có nhiều Kanji (VD `確認`) | Hiển thị từ, Kana, **Âm Hán Việt từng chữ**, nghĩa Việt, ví dụ, từ ghép họ hàng; ẩn Romaji mặc định. |
| **TC-05** | Vocab UX | Bấm `[Tiếp ▶️]` trên thẻ từ vựng | Bot gọi `editMessageText` cập nhật tại chỗ lên thẻ `2/N`, không spam tin nhắn mới. |
| **TC-06** | Audio Cache | Bấm `[🔊 Nghe từ]` lần 1 và lần 2 cho cùng 1 từ | Lần 1 gọi Edge TTS, gửi voice và lưu `audioFileId`; lần 2 dùng lại `audioFileId` không gọi TTS. |
| **TC-07** | FSRS | Trả lời 1 thẻ ôn với nút `Good` hoặc `Again` | Cập nhật đúng `stability`, `difficulty`, `dueAt`, `reps`, `lapses` qua `ts-fsrs` và ghi `ReviewLog`. |
| **TC-08** | Anti-Overwhelm | User có 60 từ quá hạn, bấm `/review` | Phiên ôn chỉ mở tối đa `dailyReviewCap` (15 thẻ); kết thúc hỏi nhẹ có muốn ôn tiếp không. |
| **TC-09** | Scheduler | Cron chạy lại nhiều lần trong cùng ngày | Ràng buộc unique `(userId, deliveryType, deliveryDate)` ngăn tạo delivery thứ 2 cùng ngày. |
| **TC-10** | Catch-up | Server nghỉ lúc `08:00`, bật lại lúc `09:30` | Cửa sổ `localHHMM >= dailyVocabTime` vẫn gửi bù bài sáng trong ngày; không gửi nếu đã qua `22:00`. |
| **TC-11** | Retry | Telegram API lỗi 503 ở lần gửi đầu | `DailyDelivery` lưu `transportStatus = FAILED`, `retryCount = 1`; lần tick sau retry **cùng bộ `DailyDeliveryItem`**. |
| **TC-12** | Anti-Backlog | User bỏ học 3 ngày liên tiếp | Ngày thứ 4 bot chỉ gửi đúng 1 gói bài hôm nay, không gửi dồn 3 ngày cũ. |
| **TC-13** | Kaiwa Setup | Bắt đầu `/kaiwa` track `IT_ENGINEERING` | `KaiwaSession` tạo mới, `targetVocabIds` chứa 2–3 từ vừa học hoặc từ hay sai của user. |
| **TC-14** | Kaiwa Voice | User gửi voice message `.ogg` trả lời lượt Kaiwa | Gemini transcribe + đánh giá tự nhiên + phản hồi Việt ngắn + câu đáp JP kèm Voice trong 1 luồng. |
| **TC-15** | Kaiwa Fallback | User bấm `[💡 Gợi ý]` hoặc `[🔘 Chọn nhanh]` | Bot hiện 2 gợi ý hoặc 3 nút trắc nghiệm; chọn nút vẫn tiếp tục đúng `turnNumber`. |
| **TC-16** | Kaiwa Recap | Hoàn thành đủ `maxTurns` (4 lượt) | Trạng thái phiên chuyển `COMPLETED`, gửi Recap Card kèm nút `[+ Lưu cụm hay vào SRS]`. |
| **TC-17** | Shadowing | User dùng `/shadow` và gửi voice nhại lại câu | AI nghe và trả về nhận xét cụ thể về phát âm/trường âm/trợ từ + ghi `AiUsageLog`. |
| **TC-18** | Capture OCR | User gửi ảnh chụp chứa đoạn tiếng Nhật khi `IDLE` | Gemini đọc ảnh, tóm tắt Việt + trích từ vựng kèm nút `[+ Lưu vào SRS]` (`ownerUserId = user.id`). |
| **TC-19** | AI Quota | User vượt `dailyAiQuota` lượt gọi AI trong ngày | Bot từ chối gọi AI, báo lịch sự và gợi ý dùng Sweep/SRS/Guided choices; không phát sinh chi phí thêm. |
| **TC-20** | Dual Deploy | Test `GET /health` và `POST /internal/cron/tick` | `/health` trả `200`; `/internal/cron/tick` trả `401` nếu thiếu `X-Cron-Secret` và `200` khi đúng secret. |
