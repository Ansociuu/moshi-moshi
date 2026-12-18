# IT Software Engineer in Japan Scenario Catalog & Output Contracts

## 1. Curated Scenario Catalog (Avoid Repetitive Prompts)

Pass recent `scenarioCode` values into `generateKaiwaOpening` so the AI avoids repeating recent topics:

### Track A: `IT_ENGINEERING` (N3–N2 & Workplace)
1. `it_standup_progress` — Báo cáo tiến độ buổi sáng (`朝会`)
2. `it_standup_blocker` — Báo kẹt task và nhờ `相談` (tư vấn)
3. `it_pr_review_request` — Nhờ đồng nghiệp review Pull Request
4. `it_pr_comment_reply` — Giải thích lý do thiết kế khi nhận comment review
5. `it_spec_clarification` — Hỏi lại PM/BrSE về điểm chưa rõ trong `仕様書` (spec)
6. `it_bug_reproduce` — Mô tả cách tái hiện bug (`再現手順`) với QA
7. `it_prod_incident` — Báo cáo nhanh sự cố production (`障害`) & hướng `切り戻し` (rollback)
8. `it_deploy_approval` — Xin phép Tech Lead deploy lên staging/production
9. `it_estimate_negotiation` — Trao đổi điều chỉnh estimate khi phát sinh yêu cầu mới
10. `it_retrospective` — Đóng góp ý kiến trong buổi `振り返り` (Sprint Retrospective)

### Track B: `OFFICE_KEIGO` (Đời sống công sở Nhật)
11. `keigo_first_day` — Chào hỏi ngày đầu nhận việc (`自己紹介` + `お世話になります`)
12. `keigo_pto_request` — Xin nghỉ phép có lương (`有給休暇`) hoặc xin làm remote
13. `keigo_late_notice` — Báo đến muộn do tàu trễ (`電車遅延`)
14. `keigo_meeting_schedule` — Hẹn lịch họp với team khác / khách hàng nội bộ
15. `keigo_leaving_office` — Chào ra về đúng văn hóa Nhật (`お先に失礼します`)

### Track C: `DAILY_LIFE` (Đời sống khi sang Nhật 01/2028)
16. `life_ward_office` — Đăng ký địa chỉ tại `区役所` (Ward Office)
17. `life_bank_account` — Mở tài khoản ngân hàng & làm thẻ
18. `life_apartment_viewing` — Đi xem nhà thuê với môi giới bất động sản
19. `life_clinic_visit` — Khám bệnh & mô tả triệu chứng ở phòng khám
20. `life_conbini_package` — Gửi/nhận bưu kiện hoặc thanh toán hóa đơn ở Konbini
21. `life_izakaya_team` — Đi ăn tối (`飲み会`) và trò chuyện tự nhiên với đồng nghiệp

## 2. Strict Zod Validation Contracts (Summary)

Ensure TypeScript Zod schemas enforce tight bounds to keep Telegram messages readable:
- `scenarioBriefVi`: max 220 chars
- `openingJp` / `botReplyJp`: max 250 chars
- `feedbackVi`: max 260 chars (at most 1 praise + 1 concrete fix)
- `hints`: array of 2 strings
- `guidedChoices`: array of 3 concise natural Japanese options
- `saveablePhrases`: 1–3 items, each containing `word`, `reading`, `hanViet` (nullable), `meaningVi`, `exampleJp`, `exampleVi`
