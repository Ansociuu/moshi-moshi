# Moshi Moshi 2.0 — Đặc tả Sản phẩm & Bản sắc Trợ lý (Product Spec)

> **Tên thương hiệu:** Moshi Moshi (もしもし)  
> **Slogan:** *毎日少しずつ – Mỗi ngày một chút.*  
> **Định vị:** Trợ lý học tiếng Nhật chủ động trên Telegram — nhẹ nhàng, thực chiến, cá nhân hóa cho hành trình **N3 → JLPT N2 (07/2027) → Kỹ sư phần mềm tại Nhật (01/2028)**.  
> **Phạm vi phiên bản 2.0:** Tối ưu sâu cho người học cá nhân trước, kiến trúc tách biệt `user_id` sẵn sàng mở rộng cho nhiều người dùng.

---

## 1. Tầm nhìn & Tinh thần giữ lại từ v1

Moshi Moshi 2.0 giữ trọn 4 giá trị cốt lõi đã định hình từ bản v1 ([archive_v1](./archive_v1/Moshi_Moshi_MVP_Technical_Specification.docx)):
1. **毎日少しずつ (Mỗi ngày một chút):** Duy trì nhịp học ngắn 5–15 phút/ngày ngay trong Telegram — ứng dụng mở hàng ngày, giảm tối đa ma sát bắt đầu.
2. **Push-first (Chủ động dẫn dắt):** Bot chủ động gửi đúng giờ sáng/tối theo múi giờ người học; bạn không cần mất sức mở app chọn bài.
3. **Anti-Guilt & Anti-Backlog (Không gây áp lực):** Bỏ lỡ một ngày **không dồn bài cũ** thành núi. Nếu hàng đợi ôn tập bị tích tụ nhiều ngày, bot giới hạn mỗi phiên vừa sức (`daily_review_cap = 15`) và tuyệt đối không dùng lời lẽ trách móc.
4. **Vòng lặp Học từ → Dùng ngay trong Kaiwa:** Từ vựng buổi sáng hoặc từ sắp quên được đưa thẳng vào tình huống giao tiếp buổi tối để chuyển trí nhớ thụ động thành phản xạ chủ động.

### Giọng điệu thương hiệu trên Telegram
* **Friendly – Encouraging – Concise – Non-judgmental.**
* **Thông điệp mẫu chuẩn:**
  * Chào lần đầu: `こんにちは！Moshi Moshi đây 🌸 Mình sẽ đồng hành cùng bạn chinh phục N2 (07/2027) và chuẩn bị sang Nhật làm IT (01/2028) nhé!`
  * Từ vựng sáng: `おはようございます！☀️ Hôm nay mình có 10 từ mới + 1 lượt ôn nhẹ cho bạn đây.`
  * Kaiwa tối: `Đến giờ luyện phản xạ Kaiwa rồi! 💬 Hôm nay mình thử tình huống công sở IT nhé.`
  * Phản hồi đúng: `やった！Chuẩn rồi ✨ Tiếp tục giữ nhịp này nhé.`
  * Phản hồi chưa tự nhiên: `Ý bạn rất rõ rồi! Để giống người Nhật nói ở công ty hơn, mình thử cách này nhé:`
  * Nhắc nhẹ khi vắng: `Moshi Moshi ghé thăm chút nè 🌸 Hôm nay rảnh 3 phút thì làm một lượt nhẹ với mình nhé.`

*(Ghi chú về Brand Guide v1: Các quy chuẩn màu `#F4A6B7 / #FFF7EF / #59443F`, font Nunito/Noto Sans JP sẽ được kích hoạt nếu sau này mở rộng Telegram Mini App hoặc Landing Page; trong Telegram chat thuần, ưu tiên định dạng HTML sạch, nút bấm rõ ràng và tối đa 1–2 emoji/tin nhắn).*

---

## 2. Bài toán thời gian & Lộ trình 4 giai đoạn (12/2026 → 01/2028)

### Thực tế con số (tính từ 18/12/2026)
* **Mốc 1 — Kỳ thi JLPT N2 (dự kiến Chủ nhật đầu tháng 7, 04/07/2027):** Còn **~198 ngày (~6,5 tháng)**.
* **Mốc 2 — Sang Nhật làm Kỹ sư Phần mềm (01/2028):** Còn **~380 ngày (~12,5 tháng)**.
* **Khối lượng kiến thức N5 → N2:** Khoảng **5.000–5.800 từ vựng** và **~1.000 chữ Kanji**.
* **Lý do bỏ giới hạn cứng 5 từ/ngày của v1:** Với 5 từ/ngày, 198 ngày chỉ đi được ~990 từ — không thể quét lại N5–N3 và học kịp N2. Nhưng vì người học chính hiện đang ở **N3**, bạn đã biết ~75–85% từ N5–N4 và ~50% từ N3. Giải pháp là **Chế độ Quét lỗ hổng (Triage Sweep)** kết hợp **FSRS**.

### Bốn giai đoạn thích ứng (`LearningPhase`)

| Giai đoạn (`learning_phase`) | Thời gian mục tiêu | Nhịp học mỗi ngày | Mục tiêu đầu ra |
| :--- | :--- | :--- | :--- |
| **`SWEEP_N5_N4`** | Cuối 12/2026 – 01/2027 (~5 tuần) | Quét nhanh **20–30 từ/ngày** (N5→N4) + ôn FSRS lỗ hổng (cap 15) + 1 Kaiwa ngắn | Lấp sạch lỗ hổng N5–N4 (~200–350 từ/Kanji yếu đưa vào SRS); từ đã biết chuyển thẳng `MASTERED`. |
| **`SWEEP_N3`** | 02/2027 – 03/2027 (~8 tuần) | Quét **15–20 từ/ngày** (N3) + **5 từ IT/Đời sống** + ôn FSRS + 1 Kaiwa | Củng cố chắc nền N3 (~500–700 từ yếu); bắt đầu quen từ vựng công sở IT & phản xạ nói câu dài hơn. |
| **`SPRINT_N2`** | 04/2027 – 06/2027 (~13 tuần) | Học **15 từ mới N2/ngày** (ưu tiên Kanji ghép 熟語 & tần suất thi cao) + ôn FSRS (cap 20) + 1 Kaiwa | Đủ vốn ~1.800–2.000 từ & Kanji cốt lõi N2 để tự tin thi đỗ JLPT N2 tháng 07/2027. |
| **`JAPAN_WORK_PREP`** | 07/2027 – 01/2028 (~6 tháng) | Học **8–10 từ IT/Công sở/Đời sống Nhật/ngày** + ôn FSRS + **Kaiwa chuyên sâu Voice-first & Shadowing** | Phản xạ mượt `朝会` (họp sáng), `報連相`, Code/PR Review, báo sự cố, `敬語` cơ bản & thủ tục sống tại Nhật. |

*(Người dùng vẫn có thể luyện xen kẽ track `IT_ENGINEERING` hoặc `DAILY_LIFE` ngay từ giai đoạn đầu để tăng hứng thú và phản xạ sớm).*

---

## 3. Đặc tả 6 Vòng lặp Chức năng Cốt lõi

### 3.1. Onboarding & Cấu hình (`/start`, `/settings`, `/roadmap`)
1. `/start`: Bot tạo/cập nhật bản ghi `User` theo `telegram_id`.
2. Hỏi nhanh trình độ hiện tại (`N5 / N4 / N3 / N2`) và mục tiêu (có sẵn nút chọn nhanh *Lộ trình N3 → N2 (07/2027) → IT Nhật (01/2028)*).
3. Xác nhận múi giờ (mặc định `Asia/Ho_Chi_Minh`), giờ gửi sáng (mặc định `08:00`) và giờ Kaiwa tối (mặc định `20:00`).
4. `/roadmap`: Hiển thị đếm ngược tới ngày thi N2 & ngày sang Nhật, tỷ lệ từ đã quét/đang ôn/đã thuộc theo từng cấp `N5, N4, N3, N2` và `IT_SOFTWARE`.
5. `/settings`: Đổi `learning_phase`, `daily_new_limit`, `daily_sweep_limit`, `daily_review_cap`, bật/tắt `show_romaji` (mặc định `false`), bật/tắt `hide_kaiwa_text_first` (nghe trước rồi mới hiện chữ), chọn `preferred_kaiwa_track`.

### 3.2. Quét lỗ hổng thông minh — Triage Sweep (`/sweep`)
* **Mục đích:** Đi qua kho N5, N4, N3 với tốc độ cao để **chỉ giữ lại những từ/Kanji thực sự quên hoặc hay nhầm**.
* **UX Edit-in-place (1 tin nhắn duy nhất, không spam chat):**
  * Hiển thị từng thẻ gọn: **Kanji** (ví dụ `確認`) + nút `[👁️ Hiện nghĩa & đọc]` (hoặc hiển thị ngay ở chế độ nhanh).
  * Hai nút chính:
    * `[✅ Biết chắc]` → Tạo `UserVocabulary` với `isMasteredBySweep = true`, `fsrsState = REVIEW`, không đưa vào hàng đợi ôn gần.
    * `[📌 Cần ôn]` → Tạo `UserVocabulary` với `fsrsState = NEW`, `dueAt = now()` để đi vào luồng học chi tiết & ôn FSRS.
  * Nút phụ: `[🔊 Nghe]` · `[⏭️ Tạm dừng]`.
* Kết thúc phiên (20 từ, mất ~2 phút), bot tổng kết: *Đã quét 20 từ: 14 từ biết chắc, 6 từ đưa vào sổ ôn FSRS*.

### 3.3. Học Từ vựng & Kanji (Daily Vocab Deck + Hán Việt)
Mỗi ngày vào giờ sáng (hoặc khi gõ `/vocab`), bot gửi **1 thẻ tương tác duy nhất** (`1/N`, bấm lật tới/lui bằng `editMessageText`):
* **Nội dung hiển thị trên 1 thẻ:**
  1. Từ vựng + Cách đọc Kana + Loại từ (VD: `確認 (かくにん) · Danh từ / する`) — *ẩn Romaji trừ khi bật `show_romaji`*.
  2. **Âm Hán Việt & Bóc tách từng Kanji:** VD: **XÁC NHẬN** = `確` (Xác: chắc chắn) + `認` (Nhận: nhận biết).
  3. Nghĩa tiếng Việt ngắn gọn + sắc thái dùng (công sở / đời sống / khẩu ngữ).
  4. 1 câu ví dụ thực tế (ưu tiên ngữ cảnh công sở IT hoặc đời sống Nhật) + dịch nghĩa tiếng Việt.
  5. **Từ ghép họ hàng (Word Family)** gợi ý từ bảng `vocabulary_kanji` (VD: `確実`, `認識`).
* **Nút hành động dưới thẻ:**
  * `[🔊 Nghe từ]` · `[🗣️ Nghe câu]` (gửi voice dùng `audioFileId` đã cache hoặc tạo mới qua Edge TTS)
  * `[✅ Đã biết (bỏ qua)]` (nếu gặp từ đã quen, đánh dấu `isMasteredBySweep = true` và đổi sang từ khác nếu muốn)
  * `[◀️ Trước]` · `[Tiếp ▶️]`

### 3.4. Ôn tập thông minh FSRS (`/review` + nhắc tự động)
* **Thuật toán:** `ts-fsrs` (v5) chuẩn hóa trên từng `UserVocabulary`.
* **Giới hạn chống ngợp (`daily_review_cap`):** Dù có 100 từ đến hạn, mỗi phiên mặc định chỉ mở **15 từ**. Hết 15 từ mới hỏi nhẹ: *"Bạn đã xong gói hôm nay ✨ Muốn ôn thêm 10 từ nữa không?"*
* **Đa dạng chiều kiểm tra (`QuizType`):** Luân phiên tự động để chống học vẹt:
  * `KANJI_TO_MEANING`: Hiện Kanji trần (không Furigana) → tự nhớ cách đọc + nghĩa.
  * `MEANING_TO_WORD`: Hiện nghĩa Việt + âm Hán Việt gợi ý → nhớ lại từ tiếng Nhật (bổ trợ trực tiếp cho Kaiwa).
  * `AUDIO_RECALL`: Gửi audio ngắn → nghe ra từ và nghĩa.
* **4 nút đánh giá FSRS sau khi lật đáp án:**
  * `[😵 Quên (Again)]` · `[😅 Khó (Hard)]` · `[🙂 Tốt (Good)]` · `[😎 Dễ (Easy)]` (kèm thời gian dự kiến lần ôn sau ngay trên nút, VD `Good (3d)`).

### 3.5. Kaiwa Thực chiến Voice-first & Shadowing (`/kaiwa`, `/shadow`)
* **Lịch tối tự động (20:00)** hoặc bấm `/kaiwa` bất cứ lúc nào.
* **Cấu trúc 1 phiên Micro-Kaiwa (3–4 lượt thoại):**
  1. **Chọn ngữ cảnh & gài từ mục tiêu:** Bot tự lấy **2–3 từ** từ danh sách bạn vừa học buổi sáng hoặc từ có số lần `lapses` cao, kết hợp 1 kịch bản thuộc track đã chọn (`IT_ENGINEERING`, `OFFICE_KEIGO`, `DAILY_LIFE`).
  2. **Thẻ mở đầu:** Mô tả ngắn bối cảnh bằng tiếng Việt + danh sách **Từ mục tiêu hôm nay** + câu mở đầu của đối phương (Text + Voice; nếu bật `hide_kaiwa_text_first`, câu đầu gửi Voice trước kèm nút `[👀 Hiện chữ]`).
  3. **Phản hồi của bạn:** Bạn có thể **nhấn giữ Mic nói tiếng Nhật** (khuyến khích) hoặc **gõ text tiếng Nhật** hoặc bấm phao cứu sinh:
     * `[💡 Gợi ý]` — hiện 2–3 khung câu / từ khóa gợi ý.
     * `[🔘 Chọn nhanh]` — chuyển lượt đó sang 3 phương án trắc nghiệm (Guided Mode) khi đang bận hoặc bí quá.
     * `[⏭️ Kết thúc sớm]` — đóng phiên và vẫn nhận Recap.
  4. **Phản hồi tức thì từng lượt:** Bot nghe/đọc câu của bạn → khen hoặc chỉnh nhẹ 1 điểm quan trọng nhất bằng tiếng Việt → gợi ý 1 cách nói tự nhiên hơn → nói tiếp lượt sau (kèm Voice).
  5. **Recap Card cuối buổi (gọn tối đa 5–7 dòng):**
     * Tổng kết từ mục tiêu đã dùng được.
     * 1–2 mẫu câu chỉnh sửa tự nhiên nhất (so sánh *Bạn nói* vs *Người Nhật hay nói*).
     * Nút `[+ Lưu cụm hay vào SRS]` để biến câu nói hay thành thẻ ôn lâu dài!
* **Chế độ Shadowing 1 phút (`/shadow`):** Bot gửi 1 câu nói thực dụng (VD câu báo cáo tiến độ trong Daily Standup) kèm audio mẫu → bạn nói lại bằng Voice → AI nghe trực tiếp file `.ogg` và nhận xét về chữ bị nuốt âm, trợ từ, tốc độ và ngữ điệu.

### 3.6. Bắt từ 24/7 — Personal Capture (Gửi thẳng vào chat)
Bất cứ khi nào bạn đang **không ở trong một phiên Kaiwa/Review active**:
* Gửi **1 từ hoặc 1 câu tiếng Nhật** (hoặc lẫn Việt-Nhật để hỏi) → Bot phân tích: nghĩa tiếng Việt, tách từng Kanji + Hán Việt, giải thích mẫu ngữ pháp chính, đưa 1 ví dụ tương tự.
* Gửi **1 tấm ảnh chụp màn hình** (đoạn code/comment tiếng Nhật, đề JLPT, slide công ty, manga, biển báo) → Gemini Vision đọc chữ, tóm tắt ý nghĩa và trích xuất **3–5 từ vựng đáng học nhất**.
* Kèm các nút `[+ Lưu vào SRS]` (lưu vào `vocabulary` với `ownerUserId = user.id`, `domain = USER_CUSTOM`) để ngày mai bạn ôn lại bằng FSRS.

---

## 4. Quy tắc Nghiệp vụ Chuẩn hóa

| Mã | Quy tắc |
| :--- | :--- |
| **SWP-01** | Trong `SWEEP_*`, từ đã có trong `user_vocabulary` không xuất hiện lại trong luồng Sweep. |
| **SWP-02** | Bấm `Biết chắc` đặt `isMasteredBySweep = true`, không đưa vào hàng đợi `dueAt` hằng ngày. |
| **VOC-01** | Mỗi ngày phân phối tối đa `daily_new_limit` từ theo `learning_phase`; ưu tiên từ có `frequency_rank` nhỏ (tần suất cao) và gắn với mục tiêu giai đoạn. |
| **VOC-02** | Bỏ lỡ 1 hoặc nhiều ngày không cộng dồn bài mới cho ngày kế tiếp. |
| **SRS-01** | Mọi lịch ôn đều tính bằng `ts-fsrs`; trường hợp quá hạn nhiều ngày, mỗi lần gọi phiên ôn chỉ lấy tối đa `daily_review_cap` thẻ ưu tiên thẻ quá hạn nhẹ/lapses cao trước. |
| **KAI-01** | Một `KaiwaSession` có tối đa `max_turns` lượt (mặc định 4) để giữ phiên học dưới 5 phút. |
| **KAI-02** | Nếu người dùng đã vượt `daily_ai_quota` lượt gọi AI trong ngày, bot thông báo lịch sự và tự động chuyển sang chế độ ôn thẻ / Guided không tốn AI. |
| **CAP-01** | Từ do user tự thêm (`USER_CUSTOM`) chỉ hiển thị cho chính `owner_user_id` đó (tách biệt dữ liệu giữa các user khi mở rộng). |
| **SCH-01** | Mọi lịch đẩy bài tự động (`DAILY_VOCAB`, `DAILY_SWEEP`, `DAILY_KAIWA`) khóa duy nhất theo `(user_id, delivery_type, delivery_date)` theo **ngày địa phương (`user.timezone`)**. |
| **SCH-02** | Retry lỗi mạng Telegram chỉ cập nhật trên cùng bản ghi `DailyDelivery` (`retry_count <= 3`), không chọn lại bộ từ khác. |
