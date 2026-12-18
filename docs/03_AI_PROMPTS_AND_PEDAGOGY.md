# Moshi Moshi 2.0 — AI Prompts, Voice Pipeline & Sư phạm IT Nhật Bản

Tài liệu này quy định cách sử dụng AI hiệu quả về chi phí (dùng **Gemini 2.5 Flash** đa phương thức), định dạng JSON đầu ra có kiểm soát bằng Zod, và chiến lược dữ liệu cho mục tiêu **JLPT N2 (07/2027) → Kỹ sư Phần mềm tại Nhật (01/2028)**.

---

## 1. Nguyên tắc Thiết kế AI trong Moshi Moshi 2.0

1. **Một API đa phương thức duy nhất:** Gemini 2.5 Flash nhận trực tiếp:
   * **Text** (prompt + lịch sử 3–4 lượt thoại ngắn),
   * **Audio `.ogg` (Opus)** tải thẳng từ Telegram Voice Message (không cần chạy thêm Whisper/STT rời!),
   * **Image `.jpg/.png`** từ Telegram Photo (không cần dịch vụ OCR rời!).
2. **Structured Output (JSON-only):** Mọi lời gọi AI phải ép trả về JSON chuẩn (dùng `responseMimeType: "application/json"` + schema), sau đó validate bằng **Zod** ở backend; nếu AI trả lỗi định dạng, retry tối đa 1 lần hoặc fallback sang câu trả lời an toàn.
3. **Ngắn gọn để tối ưu tốc độ & token:** Context mỗi phiên Kaiwa chỉ chứa 3–4 lượt thoại gần nhất + 2–3 từ vựng mục tiêu (~600–1.200 input tokens, ~250 output tokens/lượt → chi phí cực thấp).
4. **Sư phạm không phán xét:** AI sửa lỗi bằng cách chỉ ra *1 lỗi quan trọng nhất* (ưu tiên trợ từ, chia động từ, độ lịch sự `です/ます` vs `タメ口` vs `敬語`) và đưa *1 câu gợi ý tự nhiên hơn*, tránh viết bài giảng ngữ pháp dài dòng trên màn hình điện thoại.

---

## 2. Đặc tả 5 Prompt Cốt lõi & JSON Output Schema

### 2.1. `generateKaiwaOpening` — Khởi tạo tình huống Micro-Kaiwa
* **Đầu vào:** `jlptLevel`, `track` (`IT_ENGINEERING | OFFICE_KEIGO | DAILY_LIFE`), `targetWords[]` (2–3 từ kèm nghĩa Việt), `recentScenarioCodes[]` (tránh lặp), `maxTurns` (mặc định 4).
* **System Rule:** Tạo tình huống thực tế (1 câu bối cảnh tiếng Việt, vai AI là đồng nghiệp/PM/nhân viên cửa hàng/bác sĩ...), câu mở đầu bằng tiếng Nhật phù hợp level và độ lịch sự của vai diễn, kèm bản dịch Việt và 2 gợi ý trả lời.
* **JSON Output:**
```json
{
  "scenarioCode": "it_daily_standup_delay",
  "scenarioTitle": "Báo cáo tiến độ trong buổi họp sáng (朝会)",
  "scenarioBriefVi": "Bạn là dev trong team Nhật. Anh Tanaka (Tech Lead) hỏi tiến độ task API hôm nay của bạn.",
  "aiRoleDesc": "Tanaka-san, Tech Lead thân thiện, dùng です/ます lịch sự tự nhiên.",
  "openingJp": "おはようございます！昨日のAPIの実装、進捗はどうですか？",
  "openingVi": "Chào buổi sáng! Tiến độ làm API hôm qua đến đâu rồi bạn?",
  "hints": [
    "Khung: ～は終わりましたが、～を確認中です。",
    "Từ gợi ý: 実装 (じっそう), 確認 (かくにん)"
  ],
  "guidedChoices": [
    "だいたい終わりました。今テストを確認中です。",
    "すみません、少し遅れています。今日中に終わります。",
    "まだ調査中です。午後にもう一度確認します。"
  ]
}
```

### 2.2. `evaluateKaiwaTurn` — Nghe/Đọc phản hồi & Tiếp tục hội thoại
* **Đầu vào:** `scenarioContext`, `targetWords[]`, `historyTurns[]`, `currentTurn`, `maxTurns`, và `userInput` (hoặc `{ type: "TEXT", text }` hoặc `{ type: "VOICE", mimeType: "audio/ogg", base64Audio }`).
* **Nhiệm vụ AI:**
  1. Nếu đầu vào là **Voice**, chép chính xác những gì người học nói (`transcriptJp`, giữ nguyên chỗ ngập ngừng/lỗi thật để sửa đúng, không tự ý sửa đẹp khi transcribe!).
  2. Nhận diện các từ trong `targetWords[]` mà người học đã dùng được (`usedTargetWords[]`).
  3. Đưa `feedbackVi` ngắn gọn (tối đa 2 câu: 1 điểm tốt + 1 chỗ cần chỉnh nếu có).
  4. Đưa `naturalSuggestionJp` (câu tự nhiên hơn theo đúng ngữ cảnh công ty/đời sống).
  5. Nếu `currentTurn < maxTurns`, sinh tiếp câu đáp tự nhiên của vai AI (`botReplyJp`, `botReplyVi`, `hints`, `guidedChoices`); nếu là lượt cuối, đặt `shouldEnd = true` với câu kết thúc hội thoại tự nhiên.
* **JSON Output:**
```json
{
  "transcriptJp": "すみません、きのうのAPIはほとんどおわりました。いまかくにんしています。",
  "usedTargetWords": ["確認"],
  "isUnderstandable": true,
  "feedbackVi": "Ý rõ và đúng độ lịch sự công sở! Chỉ cần đổi 'いまかくにんしています' thành 'いま確認中です' nghe sẽ gọn kiểu kỹ sư Nhật hơn.",
  "naturalSuggestionJp": "昨日のAPIはほぼ実装が終わって、今テストを確認中です。",
  "shouldEnd": false,
  "botReplyJp": "なるほど、順調ですね！午後のレビューに出せそうですか？",
  "botReplyVi": "À vậy là ổn rồi! Chiều nay có kịp đưa lên code review không?",
  "hints": ["はい、午後にプルリクを出します。", "はい、15時ごろまでに準備できます。"],
  "guidedChoices": [
    "はい、午後にプルリクを出せると思います。",
    "テスト次第ですが、夕方までには出します。",
    "すみません、明日の朝でもよろしいでしょうか？"
  ]
}
```

### 2.3. `generateKaiwaRecap` — Tổng kết ngắn cuối buổi (Recap Card)
* **Đầu vào:** Toàn bộ `turns[]` của phiên và `targetWords[]`.
* **JSON Output:**
```json
{
  "summaryVi": "Bạn đã hoàn thành tình huống họp sáng tự tin và dùng đúng từ '確認'.",
  "strengthVi": "Phản xạ lịch sự với cấp trên (です/ます) khá tự nhiên.",
  "keyTakeawayVi": "Trong IT Nhật, dùng '～中です' (確認中, 対応中) rất gọn để báo trạng thái đang xử lý.",
  "saveablePhrases": [
    {
      "word": "確認中",
      "reading": "かくにんちゅう",
      "hanViet": "XÁC NHẬN TRUNG",
      "meaningVi": "đang trong quá trình kiểm tra/xác nhận",
      "exampleJp": "ただいま原因を確認中です。",
      "exampleVi": "Hiện tại tôi đang kiểm tra nguyên nhân."
    }
  ]
}
```
*Các phần tử trong `saveablePhrases` được gắn nút `[+ Lưu vào SRS]` để user lưu ngay nếu thấy hay.*

### 2.4. `evaluateShadowing` — Chấm phát âm Shadowing 1 phút
* **Đầu vào:** `referenceJp`, `referenceReading`, `userVoiceBase64` (`audio/ogg`).
* **JSON Output:**
```json
{
  "heardJp": "ただいまげんいんをかくにんちゅうです",
  "scoreLabel": "GOOD",
  "praiseVi": "Âm ngắt và tốc độ rất rõ ràng!",
  "fixTipVi": "Chú ý kéo dài trường âm 'ちゅう' (chuu) rõ hơn một chút để không nghe thành 'ちゅ'.",
  "retryRecommended": false
}
```

### 2.5. `analyzeCapture` — Bắt từ 24/7 (Text hoặc Ảnh chụp màn hình)
* **Đầu vào:** `text?` hoặc `imageBase64?` (`image/jpeg`/`image/png`) + `userLevel`.
* **JSON Output:**
```json
{
  "detectedJp": "本番環境で障害が発生したため、切り戻しを行います。",
  "summaryVi": "Do sự cố xảy ra trên môi trường production nên sẽ tiến hành rollback.",
  "grammarNoteVi": "「～ため」 diễn đạt nguyên nhân mang tính trang trọng/báo cáo sự cố.",
  "extractedVocab": [
    {
      "word": "本番環境",
      "reading": "ほんばんかんきょう",
      "hanViet": "BẢN PHIÊN HOÀN CẢNH",
      "meaningVi": "môi trường production",
      "wordType": "Danh từ (IT)",
      "jlptLevel": "N2",
      "exampleJp": "本番環境へのデプロイは慎重に行います。",
      "exampleVi": "Việc deploy lên môi trường production được thực hiện cẩn thận."
    },
    {
      "word": "切り戻し",
      "reading": "きりもどし",
      "hanViet": "THIẾT LỆ",
      "meaningVi": "rollback (khôi phục về bản trước)",
      "wordType": "Danh từ (IT)",
      "jlptLevel": "N2",
      "exampleJp": "エラーが増えたため、切り戻しを実施しました。",
      "exampleVi": "Vì lỗi tăng lên nên đã thực hiện rollback."
    }
  ]
}
```

---

## 3. Ma trận Sư phạm cho Kỹ sư Phần mềm tại Nhật (IT Japan Track)

Để chuẩn bị song song cho **JLPT N2 (07/2027)** và **đi làm IT tại Nhật (01/2028)**, nội dung được phân tầng theo 4 nhóm thực chiến:

| Nhóm chủ đề | Tình huống Kaiwa tiêu biểu | Từ vựng / Kanji trọng tâm (kèm Hán Việt) |
| :--- | :--- | :--- |
| **1. Daily Standup & Báo cáo (`報連相`)** | Báo tiến độ `朝会`, báo trễ deadline khéo léo, xin tư vấn khi bị kẹt task (`相談`) | `進捗` (TIẾN TRẮC), `遅れる`, `見込み` (KIẾN CỐM), `課題` (KHÓA ĐỀ), `完了`, `対応中` |
| **2. Code, PR & Deploy** | Nhờ đồng nghiệp review PR, trả lời comment review, bàn phương án sửa bug, xin phép deploy | `実装` (THỰC TRANG), `修正` (TU CHÍNH), `仕様` (SĨ DẠNG - spec), `影響範囲` (ẢNH HƯỞNG PHẠM VI), `検証` (KIỂM CHỨNG) |
| **3. Sự cố & Vận hành (`障害対応`)** | Báo cáo sự cố production, xác nhận log, thông báo rollback, viết báo cáo nguyên nhân | `障害` (CHƯỚNG NGẠI - sự cố), `原因` (NGUYÊN NHÂN), `再現` (TÁI HIỆN), `復旧` (PHỤC CỰU), `暫定対応` (TẠM ĐỊNH ĐỐI ỨNG) |
| **4. Đời sống & Kính ngữ Nhật Bản** | Thuê nhà, đăng ký cư trú tại Ward Office (`区役所`), mở ngân hàng, đi khám bệnh, ăn trưa/nomikai với team | `手続き` (THỦ TỤC), `振込` (CHẤN CỐM - chuyển khoản), `予約`, `体調`, `お疲れ様です`, `恐れ入りますが` |

**Lưu ý đặc thù IT Nhật:** Rất nhiều từ IT dùng **Katakana** (`デプロイ`, `レビュー`, `マージ`, `チケット`, `リソース`) nhưng phát âm theo âm tiết Nhật khiến người mới dễ nghe nhầm hoặc nói không ra. Shadowing và thẻ từ IT sẽ kèm audio chuẩn để làm quen cả phiên âm Katakana thực tế.

---

## 4. Chiến lược Nguồn Dữ liệu Mở (Zero-Manual-Entry Pipeline)

Không nhập tay từng từ trong database. Dữ liệu N5–N2 và Kanji được dựng qua script **enrich offline 1 lần** từ các nguồn mở:
1. **Danh sách từ JLPT N5–N2 & tần suất:** Tập hợp từ nguồn mở (như dữ liệu JLPT community word lists / JMdict tags).
2. **Nghĩa & đọc chuẩn:** Đối chiếu từ **JMdict** (EDRDG, giấy phép CC BY-SA 4.0 — ghi nhận nguồn đầy đủ trong `vocabulary.source`).
3. **Kanji & Bộ thủ:** Từ **KANJIDIC2** (EDRDG, CC BY-SA 4.0) ghép với bảng tra **Âm Hán Việt** mở.
4. **Enrichment bước 1 (Batch offline):** Dùng script Node chạy theo lô để sinh `meaning_vi` tự nhiên gọn gàng, `example_jp` + `example_vi`, `han_viet`, `mnemonic_vi` và gắn liên kết `vocabulary_kanji`, xuất ra các file seed tĩnh trong `prisma/seed/data/` (tách theo `kanji.json`, `vocab_n5.json`, `vocab_n4.json`, `vocab_n3.json`, `vocab_n2.json`, `vocab_it_japan.json`).
5. **Kiểm duyệt & Nạp IDEMPOTENT:** Script `prisma/seed/seed.ts` dùng `upsert` theo `(scopeKey, word, reading)` để nạp lại bất cứ lúc nào mà không làm mất tiến độ `UserVocabulary` của người học.
