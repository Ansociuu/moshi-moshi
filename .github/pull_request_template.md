## Tóm tắt thay đổi (Summary)
<!-- Mô tả ngắn gọn thay đổi thuộc Bước mấy (Step 1..4) và mục đích -->

## Phạm vi & Ảnh hưởng (Scope)
- [ ] Vocabulary / Kanji / Sweep
- [ ] FSRS / Scheduler
- [ ] AI Kaiwa / Shadowing / Capture
- [ ] Telegram UX / grammY
- [ ] Database Schema / Migration / Deploy

## Kiểm tra kỹ thuật (Verification)
- [ ] `npx prisma validate` đạt
- [ ] `npm run typecheck` & `npm run lint` đạt
- [ ] `npm test` & `npm run build` đạt

## Moshi Moshi 2.0 Invariants Checklist
- [ ] Mọi query/state đều tách biệt theo `userId` (multi-user safe)
- [ ] Không giữ PostgreSQL transaction khi gọi Telegram / Gemini / Edge TTS API
- [ ] Toàn bộ `callback_data` <= 64 bytes và dùng `parse_mode: "HTML"`
- [ ] Không lộ secrets (`.env`, tokens, API keys) và cập nhật `.env.example` nếu thêm biến mới
