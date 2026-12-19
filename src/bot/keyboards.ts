import { DeliveryType, KaiwaTrack, LearningPhase, ReviewRating, type User } from "@prisma/client";
import { InlineKeyboard } from "grammy";
import type { FsrsIntervalPreview } from "../modules/srs/fsrs.engine.js";
import { cb } from "./callback-data.js";

export function onboardingKeyboard(): InlineKeyboard {
  return new InlineKeyboard()
    .text("🎯 N3 → N2 (07/2027) + IT Nhật (Khuyên dùng)", cb.onboarding("N3_TO_N2_IT"))
    .row()
    .text("🚀 Tăng tốc thẳng JLPT N2", cb.onboarding("N2_SPRINT"))
    .row()
    .text("🌱 Bắt đầu nhẹ từ N5 (5 từ/ngày)", cb.onboarding("BEGINNER_N5"));
}

export function homeActionKeyboard(): InlineKeyboard {
  return new InlineKeyboard()
    .text("⚡ Quét lỗ hổng (/sweep)", cb.launch("sweep"))
    .text("📘 Học từ mới (/vocab)", cb.launch("vocab"))
    .row()
    .text("🧠 Ôn FSRS (/review)", cb.launch("review"))
    .text("🗺️ Lộ trình (/roadmap)", cb.launch("roadmap"));
}

export function sweepKeyboard(index: number, revealed: boolean): InlineKeyboard {
  const kb = new InlineKeyboard();
  if (!revealed) {
    kb.text("👁️ Hiện nghĩa & đọc", cb.sweep("rev", index))
      .text("🔊 Nghe", cb.sweep("aud", index))
      .row();
  } else {
    kb.text("🔊 Nghe phát âm", cb.sweep("aud", index)).row();
  }
  kb.text("✅ Biết chắc", cb.sweep("k", index))
    .text("📌 Cần ôn FSRS", cb.sweep("r", index))
    .row()
    .text("⏭️ Tạm dừng", cb.sweep("stop"));
  return kb;
}

export function sweepCompleteKeyboard(reviewCount: number): InlineKeyboard {
  const kb = new InlineKeyboard();
  if (reviewCount > 0) {
    kb.text("🧠 Ôn tập FSRS ngay", cb.launch("review")).row();
  }
  kb.text("⚡ Quét thêm lượt mới", cb.launch("sweep")).text("🗺️ Xem lộ trình", cb.launch("roadmap"));
  return kb;
}

export function vocabDeckKeyboard(index: number, total: number, hasExample: boolean): InlineKeyboard {
  const kb = new InlineKeyboard();
  kb.text("🔊 Nghe từ", cb.vocab("aud", index));
  if (hasExample) {
    kb.text("🗣️ Nghe câu", cb.vocab("exa", index));
  }
  kb.row().text("✅ Đã biết (bỏ qua)", cb.vocab("skip", index)).row();

  if (index > 0) {
    kb.text("◀️ Trước", cb.vocab("prev", index));
  }
  if (index + 1 < total) {
    kb.text(`Tiếp (${index + 2}/${total}) ▶️`, cb.vocab("next", index));
  } else {
    kb.text("🎉 Hoàn thành", cb.vocab("done"));
  }
  return kb;
}

export function reviewFrontKeyboard(): InlineKeyboard {
  return new InlineKeyboard()
    .text("👁️ Xem đáp án", cb.reviewShow())
    .text("🔊 Nghe", cb.reviewAud());
}

export function reviewBackKeyboard(preview: FsrsIntervalPreview): InlineKeyboard {
  return new InlineKeyboard()
    .text(`😵 Quên (${preview.AGAIN})`, cb.reviewRate(ReviewRating.AGAIN))
    .text(`😅 Khó (${preview.HARD})`, cb.reviewRate(ReviewRating.HARD))
    .row()
    .text(`🙂 Tốt (${preview.GOOD})`, cb.reviewRate(ReviewRating.GOOD))
    .text(`😎 Dễ (${preview.EASY})`, cb.reviewRate(ReviewRating.EASY))
    .row()
    .text("🔊 Nghe phát âm", cb.reviewAud());
}

export function reviewCompleteKeyboard(remainingDue: number): InlineKeyboard {
  const kb = new InlineKeyboard();
  if (remainingDue > 0) {
    kb.text("🧠 Ôn thêm 1 lượt nhỏ", cb.reviewMore()).row();
  }
  kb.text("⚡ Quét từ mới", cb.launch("sweep")).text("🗺️ Lộ trình", cb.launch("roadmap"));
  return kb;
}

export function settingsKeyboard(user: User): InlineKeyboard {
  return new InlineKeyboard()
    .text(
      user.learningPhase === LearningPhase.SWEEP_N5_N4 ? "● Quét N5→N4" : "Quét N5→N4",
      cb.settingPhase(LearningPhase.SWEEP_N5_N4),
    )
    .text(
      user.learningPhase === LearningPhase.SWEEP_N3 ? "● Quét N3" : "Quét N3",
      cb.settingPhase(LearningPhase.SWEEP_N3),
    )
    .row()
    .text(
      user.learningPhase === LearningPhase.SPRINT_N2 ? "● Sprint N2" : "Sprint N2",
      cb.settingPhase(LearningPhase.SPRINT_N2),
    )
    .text(
      user.learningPhase === LearningPhase.JAPAN_WORK_PREP ? "● IT Nhật Bản" : "IT Nhật Bản",
      cb.settingPhase(LearningPhase.JAPAN_WORK_PREP),
    )
    .row()
    .text(
      user.showRomaji ? "🔤 Tắt Romaji" : "🔤 Bật Romaji",
      cb.settingRomaji(!user.showRomaji),
    )
    .text(
      `🧠 Cap ôn: ${user.dailyReviewCap === 15 ? "20" : "15"}`,
      cb.settingCap(user.dailyReviewCap === 15 ? 20 : 15),
    )
    .row()
    .text(
      `📘 Từ mới/ngày: ${user.dailyNewLimit === 10 ? "15" : "10"}`,
      cb.settingNewLimit(user.dailyNewLimit === 10 ? 15 : 10),
    )
    .text(
      user.preferredKaiwaTrack === KaiwaTrack.IT_ENGINEERING ? "💬 Track: Đời sống" : "💬 Track: IT",
      cb.settingTrack(
        user.preferredKaiwaTrack === KaiwaTrack.IT_ENGINEERING
          ? KaiwaTrack.DAILY_LIFE
          : KaiwaTrack.IT_ENGINEERING,
      ),
    );
}

export function morningDeliveryKeyboard(
  deliveryType: DeliveryType,
  itemCount: number,
  dueReviewCount: number,
): InlineKeyboard {
  const kb = new InlineKeyboard();
  if (deliveryType === DeliveryType.DAILY_SWEEP && itemCount > 0) {
    kb.text(`⚡ Bắt đầu Quét (${itemCount} từ)`, cb.launch("sweep")).row();
  } else if (itemCount > 0) {
    kb.text(`📘 Học ${itemCount} từ mới`, cb.launch("vocab")).row();
  }
  if (dueReviewCount > 0) {
    kb.text(`🧠 Ôn FSRS (${dueReviewCount} đến hạn)`, cb.launch("review"));
  }
  return kb;
}
