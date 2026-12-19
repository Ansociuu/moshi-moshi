# Moshi Moshi 2.0 — Hướng dẫn Triển khai Kép (Render Free & VPS Docker) và Chi phí

Hệ thống được thiết kế để chạy mượt trên **2 chế độ** chỉ bằng thay đổi biến môi trường (`BOT_MODE=webhook|polling`), giúp bạn dùng thử **\$0/tháng** ngay lập tức và nâng cấp lên **VPS 24/7** bất kỳ lúc nào trong 5 phút.

---

## 1. Bảng Dự toán Chi phí Thực tế

| Thành phần | Chế độ A: Render Free (\$0) | Chế độ B: VPS 24/7 (Khuyến nghị dài hạn) | Ghi chú khi mở rộng nhiều user |
| :--- | :--- | :--- | :--- |
| **Compute (Bot)** | **\$0/tháng** (Render Free Web Service, 512MB RAM) | **~\$4–5/tháng** (~100k–130k VNĐ — Hetzner CX22 / Vultr / DigitalOcean / VPS VN) | 1 VPS 1–2GB RAM chịu tốt 500–1.000 user active |
| **PostgreSQL** | **\$0/tháng** (**Neon Free** hoặc **Supabase Free** — lưu ý *không dùng Render Postgres Free* vì bị xóa sau 30 ngày!) | **\$0/tháng** (chạy chung container `postgres:16-alpine` trong `docker-compose.yml`) | Nâng cấp Neon Launch hoặc VPS RAM cao hơn |
| **AI (Gemini 2.5 Flash)** | **\$0/tháng** (Google AI Studio Free Tier) hoặc **~\$0.3–\$1/tháng** nếu bật Pay-as-you-go | **\$0 – \$1/tháng** (nhờ prompt gọn + audio ngắn + quota kiểm soát) | Áp dụng `daily_ai_quota` theo gói Free/Pro |
| **Audio TTS** | **\$0/tháng** (`Edge TTS` + cache Telegram `file_id` vào DB) | **\$0/tháng** (`Edge TTS` + cache Telegram `file_id`) | Dùng chung `file_id` cho mọi user (0 tốn lại) |
| **Tổng cộng** | **\$0 / tháng** | **~100k–130k VNĐ / tháng** | Kiểm soát hoàn toàn qua `ai_usage_logs` |

---

## 2. Chế độ A — Triển khai Miễn phí (\$0) trên Render + Neon DB

### Đặc điểm cần lưu ý ở Render Free
* Render Free **tắt (spin down) container sau 15 phút không có request HTTP**.
* Vì vậy, **không dùng Long Polling** (`BOT_MODE=polling`) và **không dựa vào `node-cron` chạy ngầm** trên Render Free.
* **Giải pháp:**
  1. Dùng `BOT_MODE=webhook`: mỗi khi bạn nhắn cho bot, Telegram gửi HTTP POST vào `/telegram/webhook`, Render tự đánh thức container (cold start ~15–30s cho tin đầu tiên, các tin tiếp theo trong phiên phản hồi <1s).
  2. Dùng dịch vụ cron miễn phí bên ngoài (**cron-job.org** hoặc **GitHub Actions**) gọi `POST https://<app>.onrender.com/internal/cron/tick` mỗi **10 phút** kèm header `X-Cron-Secret`. Endpoint này vừa giữ/đánh thức bot đúng giờ gửi bài sáng/tối, vừa kích hoạt Scheduler kiểm tra cửa sổ thời gian địa phương (`local_time >= scheduled_time`).

### Các bước cài đặt Chế độ A
1. **Tạo DB miễn phí trên Neon.tech** (khuyên dùng, vùng Singapore `ap-southeast-1`) → lấy cả 2 chuỗi kết nối: `DATABASE_URL` (pooled `-pooler`) và `DATABASE_URL_UNPOOLED` (direct non-pooled cho `prisma migrate`, đều có `?sslmode=require`).
2. **Tạo Bot trên Telegram** qua `@BotFather` (`/newbot`) → lấy `BOT_TOKEN`.
3. **Lấy Gemini API Key** miễn phí tại Google AI Studio → `GEMINI_API_KEY` (cần từ Bước 2).
4. **Deploy lên Render bằng [render.yaml](../render.yaml):**
   * Kết nối repo GitHub vào Render Blueprint.
   * Điền các biến `sync: false` (`DATABASE_URL`, `DATABASE_URL_UNPOOLED`, `BOT_TOKEN`, `WEBHOOK_URL`, `WEBHOOK_SECRET`, `GEMINI_API_KEY`, `CRON_SECRET`).
   * Render tự chạy `npm ci && npx prisma generate && npm run build` và start `npx prisma migrate deploy && npm run start`.
5. **Đăng ký Webhook Telegram** (bot tự gọi `bot.api.setWebhook(WEBHOOK_URL, { secret_token: WEBHOOK_SECRET })` khi khởi động ở `BOT_MODE=webhook`).
6. **Cài External Cron trên cron-job.org:**
   * URL: `https://<your-service>.onrender.com/internal/cron/tick`
   * Method: `POST`
   * Header: `X-Cron-Secret: <giá trị CRON_SECRET>`
   * Schedule: `*/10 * * * *` (mỗi 10 phút).

---

## 3. Chế độ B — Triển khai 24/7 trên VPS với Docker Compose

### Tại sao nên dùng VPS khi học nghiêm túc (đặc biệt giai đoạn Sprint N2)?
* **Không cold start:** Phản hồi dưới 1 giây ngay từ tin nhắn đầu tiên.
* **Voice & Audio mượt:** Chạy Edge TTS và xử lý file `.ogg` tức thì, không lo giới hạn RAM 512MB.
* **Cron nội bộ chính xác từng phút:** `node-cron` chạy liên tục không phụ thuộc dịch vụ bên ngoài.

### Các bước cài đặt Chế độ B
1. Cài Docker & Docker Compose trên VPS Ubuntu.
2. Clone repo, copy `.env.example` → `.env`, đặt `BOT_MODE=polling` (hoặc `webhook` nếu có domain + HTTPS Caddy/Nginx).
3. Khởi động toàn bộ stack bằng [docker-compose.yml](../docker-compose.yml):
   ```bash
   docker compose up -d --build
   docker compose exec bot npx prisma migrate deploy
   docker compose exec bot npx prisma db seed
   ```
4. Theo dõi log & health:
   ```bash
   docker compose logs -f bot
   curl http://localhost:3000/health
   ```

### Backup PostgreSQL tự động trên VPS
Thêm crontab trên host VPS chạy lúc `03:00` sáng hằng ngày (giữ 14 bản gần nhất):
```bash
0 3 * * * docker exec moshi_postgres pg_dump -U moshi moshi_moshi | gzip > /backups/moshi_$(date +\%F).sql.gz && find /backups -name "moshi_*.sql.gz" -mtime +14 -delete
```

---

## 4. Chuyển đổi từ Chế độ A (Render) sang Chế độ B (VPS) trong 5 phút

1. Export dữ liệu từ Neon: `pg_dump "$NEON_DATABASE_URL" > moshi_backup.sql`.
2. Trên VPS, start container `postgres` trước rồi restore: `psql "$VPS_DATABASE_URL" < moshi_backup.sql`.
3. Cập nhật `.env` trên VPS với `BOT_MODE=polling`. Khi boot ở chế độ polling, bot tự gọi `bot.api.deleteWebhook()` để nhận tin trực tiếp từ Telegram.
4. Tắt job trên `cron-job.org` và pause web service trên Render. Toàn bộ lịch sử FSRS, Kaiwa và `file_id` audio được giữ nguyên 100%.
