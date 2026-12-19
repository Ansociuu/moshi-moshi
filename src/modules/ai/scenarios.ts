import { KaiwaTrack } from "@prisma/client";

export interface KaiwaScenarioSpec {
  code: string;
  track: KaiwaTrack;
  title: string;
  description: string;
  politenessStyle: string;
}

export const KAIWA_SCENARIOS: readonly KaiwaScenarioSpec[] = [
  // Track A: IT_ENGINEERING (10 scenarios)
  {
    code: "it_standup_progress",
    track: KaiwaTrack.IT_ENGINEERING,
    title: "Báo cáo tiến độ buổi sáng (朝会)",
    description: "Tech Lead Tanaka-san hỏi tiến độ task hôm qua và kế hoạch hôm nay trong buổi họp sáng.",
    politenessStyle: "です/ます lịch sự tự nhiên trong team công nghệ Nhật",
  },
  {
    code: "it_standup_blocker",
    track: KaiwaTrack.IT_ENGINEERING,
    title: "Báo kẹt task và nhờ tư vấn (相談)",
    description: "Bạn gặp lỗi khó khi tích hợp API/DB và báo sớm với senior để xin ý kiến tháo gỡ.",
    politenessStyle: "です/ます lịch sự, rõ ràng kiểu 報連相",
  },
  {
    code: "it_pr_review_request",
    track: KaiwaTrack.IT_ENGINEERING,
    title: "Nhờ đồng nghiệp review Pull Request",
    description: "Bạn vừa tạo PR tính năng mới và trao đổi ngắn với đồng nghiệp về phạm vi thay đổi.",
    politenessStyle: "です/ます thân thiện giữa đồng nghiệp kỹ sư",
  },
  {
    code: "it_pr_comment_reply",
    track: KaiwaTrack.IT_ENGINEERING,
    title: "Phản hồi góp ý Code Review",
    description: "Senior chỉ ra một edge case trong PR của bạn; bạn cảm ơn và giải thích phương án sửa.",
    politenessStyle: "です/ます tôn trọng, dùng ご指摘ありがとうございます",
  },
  {
    code: "it_spec_clarification",
    track: KaiwaTrack.IT_ENGINEERING,
    title: "Hỏi làm rõ Spec với PM/BrSE (仕様確認)",
    description: "Tài liệu đặc tả có 1 chỗ chưa rõ hành vi khi lỗi xảy ra; bạn hỏi lại PM để chốt trước khi code.",
    politenessStyle: "です/ます lịch sự, xác nhận kỹ bằng 念のため",
  },
  {
    code: "it_bug_reproduce",
    track: KaiwaTrack.IT_ENGINEERING,
    title: "Trao đổi cách tái hiện bug với QA (再現手順)",
    description: "QA báo có lỗi trên staging nhưng máy bạn chưa tái hiện được; bạn hỏi môi trường và các bước tái hiện.",
    politenessStyle: "です/ます hợp tác nhẹ nhàng",
  },
  {
    code: "it_prod_incident",
    track: KaiwaTrack.IT_ENGINEERING,
    title: "Báo cáo nhanh sự cố Production (障害対応)",
    description: "Hệ thống production tăng lỗi sau khi deploy; bạn báo tình hình, phạm vi ảnh hưởng và đề xuất rollback.",
    politenessStyle: "です/ます khẩn trương, ngắn gọn, chính xác",
  },
  {
    code: "it_deploy_approval",
    track: KaiwaTrack.IT_ENGINEERING,
    title: "Xin phép Tech Lead deploy bản mới",
    description: "Unit test và staging đã pass; bạn xin xác nhận để deploy lên môi trường production chiều nay.",
    politenessStyle: "です/ます lịch sự pha kính ngữ cơ bản",
  },
  {
    code: "it_estimate_negotiation",
    track: KaiwaTrack.IT_ENGINEERING,
    title: "Báo nguy cơ trễ deadline & điều chỉnh công sức",
    description: "Do phát sinh yêu cầu mới nên task cần thêm 2 ngày; bạn báo sớm cho PM để sắp xếp lại lịch.",
    politenessStyle: "です/ます khéo léo, dùng 相談 và 見込み",
  },
  {
    code: "it_retrospective",
    track: KaiwaTrack.IT_ENGINEERING,
    title: "Góp ý trong buổi Sprint Retrospective (振り返り)",
    description: "Cuối sprint, Scrum Master hỏi điều gì làm tốt và điểm nào cần cải tiến (改善) ở sprint tới.",
    politenessStyle: "です/ます cởi mở, mang tính xây dựng",
  },

  // Track B: OFFICE_KEIGO (5 scenarios)
  {
    code: "keigo_first_day",
    track: KaiwaTrack.OFFICE_KEIGO,
    title: "Chào hỏi ngày đầu nhận việc tại Nhật (自己紹介)",
    description: "Ngày đầu gia nhập công ty Nhật, trưởng phòng giới thiệu bạn với cả team và hỏi về kinh nghiệm.",
    politenessStyle: "Kính ngữ cơ bản công sở (お世話になります, よろしくお願いいたします)",
  },
  {
    code: "keigo_pto_request",
    track: KaiwaTrack.OFFICE_KEIGO,
    title: "Xin nghỉ phép có lương hoặc làm remote (有給休暇)",
    description: "Bạn xin quản lý nghỉ 1 ngày thứ Sáu tuần sau và thông báo đã bàn giao công việc ổn thỏa.",
    politenessStyle: "Kính ngữ lịch sự (～いただいてもよろしいでしょうか)",
  },
  {
    code: "keigo_late_notice",
    track: KaiwaTrack.OFFICE_KEIGO,
    title: "Báo đến muộn do tàu điện trễ (電車遅延)",
    description: "Tàu điện gặp sự cố dừng 20 phút; bạn báo sớm cho trưởng nhóm giờ dự kiến tới công ty.",
    politenessStyle: "Lịch sự khẩn trương (申し訳ございません, 遅延証明書)",
  },
  {
    code: "keigo_meeting_schedule",
    track: KaiwaTrack.OFFICE_KEIGO,
    title: "Hẹn lịch họp với team khác (日程調整)",
    description: "Bạn cần họp 30 phút với team infra để thống nhất cấu hình server; trao đổi chọn khung giờ trống.",
    politenessStyle: "Kính ngữ lịch sự (ご都合はいかがでしょうか)",
  },
  {
    code: "keigo_leaving_office",
    track: KaiwaTrack.OFFICE_KEIGO,
    title: "Chào ra về & hỏi thăm đồng nghiệp (お先に失礼します)",
    description: "Đã hoàn thành task hôm nay, bạn chào đồng nghiệp/sếp trước khi về và xác nhận đầu việc sáng mai.",
    politenessStyle: "Văn hóa chào hỏi công sở Nhật tự nhiên",
  },

  // Track C: DAILY_LIFE (6 scenarios)
  {
    code: "life_ward_office",
    track: KaiwaTrack.DAILY_LIFE,
    title: "Đăng ký địa chỉ tại Ủy ban phường (区役所)",
    description: "Mới sang Nhật, bạn mang thẻ ngoại kiều ra quầy hướng dẫn để nộp giấy chuyển đến (転入届).",
    politenessStyle: "です/ます lịch sự nơi công sở hành chính",
  },
  {
    code: "life_bank_account",
    track: KaiwaTrack.DAILY_LIFE,
    title: "Mở tài khoản ngân hàng nhận lương (銀行口座)",
    description: "Nhân viên ngân hàng hỏi mục đích mở tài khoản và xác nhận giấy tờ tùy thân + địa chỉ của bạn.",
    politenessStyle: "です/ます rõ ràng, lịch sự",
  },
  {
    code: "life_apartment_viewing",
    track: KaiwaTrack.DAILY_LIFE,
    title: "Đi xem nhà thuê với môi giới bất động sản",
    description: "Bạn hỏi nhân viên môi giới về khoảng cách ra ga, tiền nhà hằng tháng và đường truyền internet.",
    politenessStyle: "です/ます tự nhiên trong giao tiếp hàng ngày",
  },
  {
    code: "life_clinic_visit",
    track: KaiwaTrack.DAILY_LIFE,
    title: "Đi khám bệnh & mô tả triệu chứng (病院)",
    description: "Bạn bị sốt nhẹ và đau họng từ tối qua; bác sĩ hỏi triệu chứng, thời gian bị và tiền sử dị ứng thuốc.",
    politenessStyle: "です/ます rõ ràng, dễ hiểu",
  },
  {
    code: "life_conbini_package",
    track: KaiwaTrack.DAILY_LIFE,
    title: "Gửi/nhận hàng & thanh toán hóa đơn ở Konbini",
    description: "Bạn ra cửa hàng tiện lợi nhận bưu kiện đặt online và thanh toán hóa đơn điện nước.",
    politenessStyle: "です/ます nhanh gọn đời thường",
  },
  {
    code: "life_izakaya_team",
    track: KaiwaTrack.DAILY_LIFE,
    title: "Đi ăn tối giao lưu cùng đồng nghiệp Nhật (飲み会)",
    description: "Sau giờ làm, đồng nghiệp rủ đi ăn quán Nhật, gọi món và trò chuyện thoải mái về sở thích/cuộc sống ở Nhật.",
    politenessStyle: "です/ます thân mật, tự nhiên pha chút khẩu ngữ nhẹ",
  },
];

export function pickScenarioForTrack(
  track: KaiwaTrack,
  recentScenarioCodes: string[],
  randomFn: () => number = Math.random,
): KaiwaScenarioSpec {
  const pool =
    track === KaiwaTrack.FREE_TOPIC
      ? KAIWA_SCENARIOS
      : KAIWA_SCENARIOS.filter((s) => s.track === track);

  const effectivePool = pool.length > 0 ? pool : KAIWA_SCENARIOS;
  const recentSet = new Set(recentScenarioCodes);
  const fresh = effectivePool.filter((s) => !recentSet.has(s.code));
  const candidates = fresh.length > 0 ? fresh : effectivePool;

  const idx = Math.floor(randomFn() * candidates.length);
  return candidates[idx] ?? effectivePool[0]!;
}
