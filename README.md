# Moshi Moshi 2.0 (もしもし)

> **Slogan:** *毎日少しずつ – Mỗi ngày một chút.*  
> **Định vị:** Trợ lý học tiếng Nhật chủ động trên Telegram — nhẹ nhàng, thực chiến, tối ưu cho mục tiêu **N3 → JLPT N2 (07/2027) → Kỹ sư phần mềm tại Nhật (01/2028)**.

---

## Tổng quan Giải pháp 2.0

Moshi Moshi 2.0 kết hợp **lõi học tập kỷ luật (Deterministic Core)** với **trợ lý AI + Voice tiết kiệm chi phí (Smart Buddy Layer)**:
* **Quét lỗ hổng thông minh (Triage Sweep):** Lọc nhanh kho N5 → N4 → N3 để đẩy từ đã biết sang `MASTERED` và chỉ giữ lại từ yếu vào hàng đợi ôn tập.
* **Từ vựng & Kanji cho người Việt:** Bóc tách từng Kanji kèm **Âm Hán Việt**, từ ghép họ hàng, ví dụ công sở IT/đời sống và phát âm Edge TTS (cache `file_id` Telegram, tốn \$0 phí phát lại).
* **Ôn tập chuẩn `ts-fsrs`:** Đa dạng chiều nhớ (Kanji→Nghĩa, Nghĩa→Từ, Nghe→Từ), giới hạn gói ôn chống ngợp (`daily_review_cap`) và tuyệt đối không dồn bài khi bỏ lỡ.
* **Kaiwa Voice-first & Shadowing:** Hội thoại ngắn 3–4 lượt mỗi tối gài sẵn từ vựng mục tiêu, hỗ trợ **nói bằng Mic Telegram**, nút Gợi ý / Chọn nhanh, và Recap Card cuối buổi.
* **Bắt từ 24/7 (Personal Capture):** Gửi thẳng từ lạ, câu khó hoặc ảnh chụp màn hình vào chat để AI giải thích và lưu vào SRS cá nhân với 1 chạm.
* **Kiến trúc Kép sẵn sàng Mở rộng:** Modular Monolith (`Node 24 + TypeScript + grammY + Fastify + Prisma 6 + PostgreSQL`), chạy **\$0/tháng trên Render Free + Neon DB** hoặc **24/7 trên VPS Docker Compose**.

---

## Cấu trúc Tài liệu & Blueprints

| Tài liệu / File | Nội dung |
| :--- | :--- |
| [01_PRODUCT_SPEC.md](./docs/01_PRODUCT_SPEC.md) | Đặc tả sản phẩm, lộ trình 4 giai đoạn (12/2026–01/2028), 6 vòng lặp chức năng & quy tắc nghiệp vụ. |
| [02_SYSTEM_ARCHITECTURE.md](./docs/02_SYSTEM_ARCHITECTURE.md) | Kiến trúc Modular Monolith, interface `AiProvider`/`TtsProvider`, cache `file_id`, Scheduler idempotent & bảo mật. |
| [03_AI_PROMPTS_AND_PEDAGOGY.md](./docs/03_AI_PROMPTS_AND_PEDAGOGY.md) | 5 prompt Gemini 2.5 Flash (Text/Voice/Vision) kèm JSON schema, ma trận Kaiwa IT Nhật Bản & pipeline dữ liệu mở. |
| [04_DEPLOYMENT_AND_OPERATIONS.md](./docs/04_DEPLOYMENT_AND_OPERATIONS.md) | Dự toán chi phí & hướng dẫn triển khai chi tiết cho **Render Free** và **VPS Docker Compose**. |
| [05_IMPLEMENTATION_ROADMAP.md](./docs/05_IMPLEMENTATION_ROADMAP.md) | Lộ trình code 4 bước và 20 kịch bản kiểm thử nghiệm thu (`TC-01` → `TC-20`). |
| [06_DEV_WORKFLOW_AND_CICD.md](./docs/06_DEV_WORKFLOW_AND_CICD.md) | Quy trình phát triển GitHub Flow, Conventional Commits, GitHub Actions CI/CD & cấu hình Secrets. |
| [schema.prisma](./prisma/schema.prisma) | Canonical PostgreSQL schema (12 models, 14 enums, chuẩn `ts-fsrs` & multi-user). |
| [ERD.mmd](./docs/ERD.mmd) | Sơ đồ thực thể liên kết Mermaid khớp 1:1 với Prisma schema. |
| [render.yaml](./render.yaml) · [docker-compose.yml](./docker-compose.yml) · [.env.example](./.env.example) | Bộ file cấu hình deploy kép (Render Webhook & VPS Docker) và biến môi trường mẫu. |
| [.github/workflows/](./.github/workflows) | CI kiểm tra Prisma/TypeScript/Docker & CD cho Render Cron / VPS Deploy. |
| [AGENTS.md](./AGENTS.md) · `.agents/skills/` | Bộ quy chuẩn & 4 kỹ năng chuyên biệt cho AI agent khi triển khai code các bước tiếp theo. |
| `docs/archive_v1/` | Lưu trữ toàn bộ tài liệu, schema và brand guide gốc của phiên bản v1. |

---

## Bước tiếp theo

Khi sẵn sàng bắt tay vào **Bước 1 (Khởi tạo mã nguồn Core Vocab + Kanji + Sweep + FSRS + Audio)**, chỉ cần yêu cầu bắt đầu Bước 1 — toàn bộ cấu trúc, schema, quy chuẩn UX Telegram và skill đã sẵn sàng để triển khai ngay.
