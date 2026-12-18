# Telegram Callback Protocol & Card Templates

## 1. Compact `callback_data` Grammar (Guaranteed <= 64 Bytes)

Encode UUIDs without hyphens (`32 hex chars`) or use short session-scoped indexes so `prefix + payload` stays well under 64 bytes:

| Flow | Pattern | Example | Bytes |
| :--- | :--- | :--- | :--- |
| **Sweep** | `sw:<action>:<idx>` | `sw:k:0` (known), `sw:r:0` (review), `sw:rev:0` (reveal), `sw:aud:0`, `sw:stop` | 6–9 |
| **Daily Vocab** | `vc:<action>:<idx>` | `vc:next:2`, `vc:prev:2`, `vc:skip:2`, `vc:aud:2`, `vc:exa:2` | 8–9 |
| **SRS Review** | `rv:<action>:<rating>` | `rv:show`, `rv:rate:1` (Again), `rv:rate:2` (Hard), `rv:rate:3` (Good), `rv:rate:4` (Easy), `rv:aud` | 6–9 |
| **Kaiwa** | `kw:<action>:<idx>` | `kw:hint`, `kw:guide`, `kw:pick:1`, `kw:text`, `kw:end`, `kw:save:0` | 7–9 |
| **Capture Save** | `cp:save:<cacheKey>` | `cp:save:a1b2c3d4` (8-char key in `session.captureCache`) | 16 |
| **Settings** | `st:<field>:<val>` | `st:phase:SPRINT_N2`, `st:romaji:0`, `st:track:IT_ENGINEERING` | <= 25 |

> Never put raw Japanese text or full 36-char hyphenated UUIDs plus long action names inside `callback_data` if total length could approach 64 UTF-8 bytes.

## 2. Standard HTML Card Layouts

### A. Daily Vocabulary + Kanji Card
```html
📘 <b>Từ mới hôm nay (2/10)</b> · <code>N3</code>

<b>確認</b>（かくにん） · <i>Danh từ / する</i>
🏮 <b>Hán Việt:</b> XÁC NHẬN
  • <code>確</code> (Xác): chắc chắn
  • <code>認</code> (Nhận): nhận biết
🇻🇳 <b>Nghĩa:</b> xác nhận, kiểm tra lại

💬 <b>Ví dụ:</b>
本番環境へ反映する前に、設定を確認してください。
<i>→ Trước khi áp dụng lên production, hãy kiểm tra lại cấu hình.</i>

🔗 <b>Từ họ hàng:</b> 確実 (Xác thực), 認識 (Nhận thức)
```

### B. FSRS Review Card (Front vs Back)
* **Front (`KANJI_TO_MEANING`):**
```html
🧠 <b>Ôn tập FSRS (4/15)</b>

Nhớ lại cách đọc &amp; nghĩa của từ sau:

👉 <b>障害</b>

<i>Nhẩm trong đầu rồi bấm "Xem đáp án" nhé 🌸</i>
```
* **Back:** Reveals reading `しょうがい`, Hán Việt `CHƯỚNG NGẠI`, Vietnamese meaning, example, and 4 rating buttons with dynamic next-interval labels (`Quên (10m)`, `Khó (1d)`, `Tốt (4d)`, `Dễ (7d)`).

### C. Kaiwa Turn Feedback + Reply
```html
💬 <b>Lượt 2/4 · Họp sáng (朝会)</b>

✨ <b>Nhận xét:</b> Ý rất rõ và lịch sự! Đổi <code>いまかくにんしています</code> thành <code>いま確認中です</code> sẽ gọn kiểu kỹ sư Nhật hơn.
💡 <b>Gợi ý tự nhiên:</b> 昨日のAPIはほぼ終わって、今テストを確認中です。

━━━━━━━━━━━━━━
🗣 <b>Tanaka-san:</b>
なるほど、順調ですね！午後のレビューに出せそうですか？
<i>(À vậy là ổn rồi! Chiều nay có kịp đưa lên code review không?)</i>
```

## 3. Friendly Error & Fallback Messages

- **Quota reached:** `Hôm nay bạn đã dùng hết 30 lượt AI rồi 🌸 Để tiết kiệm và giữ sức, mình chuyển sang bấm chọn nhanh hoặc ôn thẻ FSRS nhé!`
- **Audio decode hiccup:** `Moshi Moshi chưa nghe rõ đoạn voice vừa rồi 😅 Bạn thử nói lại gần mic hơn hoặc gõ text giúp mình nhé.`
- **Expired session button:** `Phiên thẻ này đã cũ rồi 🌸 Gõ /vocab, /review hoặc /kaiwa để mình mở phiên mới cho bạn nhé!`
