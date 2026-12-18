# Moshi Moshi 2.0 — Quy trình Phát triển Mã nguồn & CI/CD

Tài liệu này chuẩn hóa quy trình làm việc trên GitHub (`Ansociuu/moshi-moshi`) để giữ chất lượng code ổn định từ **Bước 1 (Core MVP)** đến khi vận hành thực tế và mở rộng nhiều người dùng.

---

## 1. Chiến lược Nhánh (GitHub Flow) & Quy ước Commit

* **Nhánh chính (`main`):** Luôn ở trạng thái sạch, chạy được và vượt qua toàn bộ CI.
* **Nhánh tính năng:** Khi triển khai từng phần mới, tạo nhánh ngắn từ `main`:
  * `feat/step1-core-vocab-fsrs` — tính năng mới
  * `fix/scheduler-timezone-window` — sửa lỗi
  * `docs/update-kaiwa-prompts` — tài liệu
  * `chore/eslint-vitest-setup` — cấu hình/tooling
* **Conventional Commits:** Đặt tiêu đề commit rõ ràng theo mẫu `<type>(<scope>): <mô tả ngắn>`:
  * `feat(sweep): implement triage sweep handler and edit-in-place card`
  * `fix(audio): handle telegram file_id cache miss gracefully`
  * `docs(design): initialize Moshi Moshi 2.0 architecture, schema, skills, and CI/CD`
  * `chore(ci): enable npm dependency updates in dependabot`

---

## 2. Hệ thống CI/CD (`.github/workflows/`)

| Workflow | Khi nào chạy | Nhiệm vụ chính |
| :--- | :--- | :--- |
| [ci.yml](../.github/workflows/ci.yml) | Tự động khi `push` hoặc mở `PR` vào `main` | 1. Kiểm tra `prisma validate` trên `prisma/schema.prisma`.<br>2. Khi có `package.json` (từ Bước 1): tự động chạy `prisma generate`, `typecheck`, `lint`, `test`, `build`.<br>3. Khi có `Dockerfile`: kiểm tra `docker build` không lỗi. |
| [cron-tick.yml](../.github/workflows/cron-tick.yml) | Bấm tay (`workflow_dispatch`) hoặc bật lịch `*/15 * * * *` | Hỗ trợ **Chế độ A (Render Free)**: gọi `POST /internal/cron/tick` kèm `X-Cron-Secret` để đánh thức và chạy Scheduler. *(Mặc định comment dòng `schedule` để tránh chạy thừa trước khi deploy).* |
| [deploy-vps.yml](../.github/workflows/deploy-vps.yml) | Bấm tay hoặc push tag `v*` (VD `v1.0.0`) | Hỗ trợ **Chế độ B (VPS Docker)**: SSH vào VPS, `git pull --ff-only`, `docker compose up -d --build`, chạy `prisma migrate deploy` và kiểm tra `/health`. |

---

## 3. Cấu hình GitHub Repository Secrets

Vào **GitHub Repo → Settings → Secrets and variables → Actions** để khai báo khi deploy:

| Secret Name | Bắt buộc cho chế độ | Ý nghĩa |
| :--- | :--- | :--- |
| `RENDER_APP_URL` | Mode A (Render) | URL ứng dụng Render, VD `https://moshi-moshi-bot.onrender.com` |
| `CRON_SECRET` | Mode A (Render) | Chuỗi bí mật khớp với `CRON_SECRET` trên Render |
| `VPS_HOST` | Mode B (VPS) | IP hoặc domain của VPS |
| `VPS_USER` | Mode B (VPS) | User SSH trên VPS (VD `ubuntu` hoặc `deploy`) |
| `VPS_SSH_KEY` | Mode B (VPS) | Private SSH key dùng để deploy từ GitHub Actions |
| `VPS_PORT` | Mode B (tùy chọn) | Cổng SSH nếu khác `22` |
| `VPS_APP_DIR` | Mode B (tùy chọn) | Thư mục chứa repo trên VPS (mặc định `~/moshi-moshi`) |

*(Lưu ý: Khi chạy trên Render, các biến bí mật như `BOT_TOKEN`, `GEMINI_API_KEY`, `DATABASE_URL`, `WEBHOOK_SECRET` được nhập trực tiếp trên **Render Dashboard** khi import `render.yaml`, không cần lưu trong GitHub Secrets).*

---

## 4. Bộ Công cụ Chất lượng Mã nguồn sẽ cài ở Bước 1

Khi khởi tạo `package.json` ở Bước 1, dự án sẽ thiết lập đồng bộ các lệnh mà `ci.yml` tự động gọi:
* **TypeScript strict (`tsc --noEmit`)** → script `npm run typecheck`
* **ESLint v9 (Flat Config) + TypeScript-ESLint** → script `npm run lint`
* **Prettier** → script `npm run format:check`
* **Vitest** (test nhanh ESM/TypeScript cho `ts-fsrs`, `callback_data` <= 64 bytes, timezone catch-up window, Zod AI output parsing) → script `npm test`
* **Line endings & Node version:** Đã khóa sẵn qua `.gitattributes` (LF), `.editorconfig` và `.nvmrc` (`24`).

---

## 5. Khuyến nghị Thiết lập Repo trên GitHub

1. **Quyền riêng tư (Visibility):** Repo `Ansociuu/moshi-moshi` hiện đang là **Public**. Điều này hoàn toàn ổn (vì không chứa secret thật và dữ liệu học cá nhân nằm ở Postgres riêng), nhưng nếu muốn riêng tư hơn khi thêm các prompt hoặc dữ liệu cá nhân, bạn có thể chuyển sang **Private** bất cứ lúc nào trong *Settings → Danger Zone*. (Render Free và GitHub Actions miễn phí vẫn hỗ trợ repo Private).
2. **Branch Protection (tùy chọn khi làm việc nhiều nhánh):** Bật *Require status checks to pass before merging* cho nhánh `main` và chọn 3 job của `ci.yml` (`Validate Prisma Schema`, `Typecheck, Lint, Test & Build`, `Docker Build Check`).
3. **Kích hoạt Dependabot cho npm ở Bước 1:** Sau khi tạo `package.json` và `package-lock.json`, bỏ comment khối `npm` trong [dependabot.yml](../.github/dependabot.yml) để nhận cảnh báo vá bảo mật tự động.
