import { DeliveryType, KaiwaTrack, LearningPhase, ReviewRating, type User } from "@prisma/client";
import { InlineKeyboard } from "grammy";
import type { GuidedChoice, SaveablePhrase } from "../modules/ai/ai.schemas.js";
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
    .text("💬 Luyện Kaiwa (/kaiwa)", cb.launch("kaiwa"))
    .row()
    .text("🎙️ Shadowing 1p", cb.launch("shadow"))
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
    )
    .row()
    .text(
      user.hideKaiwaTextFirst ? "🎧 Ẩn chữ Kaiwa: BẬT" : "🎧 Ẩn chữ Kaiwa: TẮT",
      cb.settingHideKaiwaText(!user.hideKaiwaTextFirst),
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

export function eveningKaiwaDeliveryKeyboard(preferredTrack: KaiwaTrack): InlineKeyboard {
  return new InlineKeyboard()
    .text("💬 Bắt đầu Kaiwa ngay", cb.kaiwaStart(preferredTrack))
    .row()
    .text("🎙️ Shadowing 1 phút", cb.launch("shadow"))
    .text("🎯 Chọn chủ đề khác", cb.launch("kaiwa"));
}

export function kaiwaTrackPickerKeyboard(): InlineKeyboard {
  return new InlineKeyboard()
    .text("💻 IT & Kỹ sư phần mềm (朝会 / PR / 障害)", cb.kaiwaStart(KaiwaTrack.IT_ENGINEERING))
    .row()
    .text("🏢 Công sở & Kính ngữ (報連相 / 有給)", cb.kaiwaStart(KaiwaTrack.OFFICE_KEIGO))
    .row()
    .text("🇯🇵 Đời sống Nhật Bản (区役所 / 病院 / 銀行)", cb.kaiwaStart(KaiwaTrack.DAILY_LIFE));
}

export function kaiwaTurnKeyboard(hideText: boolean): InlineKeyboard {
  const kb = new InlineKeyboard();
  if (hideText) {
    kb.text("👀 Hiện chữ Nhật", cb.kaiwaRevealText()).text("🔊 Nghe lại", cb.kaiwaAudio()).row();
  } else {
    kb.text("🔊 Nghe lại", cb.kaiwaAudio()).row();
  }
  kb.text("💡 Gợi ý", cb.kaiwaHint())
    .text("🔘 Chọn nhanh", cb.kaiwaGuide())
    .row()
    .text("⏭️ Kết thúc & xem Recap", cb.kaiwaEnd());
  return kb;
}

const CHOICE_BADGES = ["1️⃣", "2️⃣", "3️⃣", "4️⃣"];

export function kaiwaGuidedChoicesKeyboard(
  choices: ReadonlyArray<GuidedChoice | string>,
): InlineKeyboard {
  const kb = new InlineKeyboard();
  choices.forEach((_choice, idx) => {
    const badge = CHOICE_BADGES[idx] ?? `${idx + 1}.`;
    kb.text(`${badge} Chọn câu ${idx + 1}`, cb.kaiwaPick(idx));
    if (choices.length <= 3) {
      // Keep 2-3 compact buttons neatly on one row
      return;
    }
    if (idx % 2 === 1) {
      kb.row();
    }
  });
  kb.row()
    .text("💡 Xem ngữ pháp", cb.kaiwaHint())
    .text("⏭️ Kết thúc & Recap", cb.kaiwaEnd());
  return kb;
}

export function kaiwaRecapKeyboard(
  phrases: SaveablePhrase[],
  savedIndexes: number[],
): InlineKeyboard {
  const kb = new InlineKeyboard();
  const savedSet = new Set(savedIndexes);

  phrases.forEach((p, idx) => {
    if (savedSet.has(idx)) {
      kb.text(`✅ Đã lưu: ${p.word}`, cb.kaiwaSavePhrase(idx)).row();
    } else {
      kb.text(`+ Lưu vào SRS: ${p.word}`, cb.kaiwaSavePhrase(idx)).row();
    }
  });

  kb.text("💬 Luyện Kaiwa mới", cb.launch("kaiwa"))
    .text("🎙️ Shadowing 1p", cb.launch("shadow"))
    .row()
    .text("🧠 Ôn FSRS", cb.launch("review"));
  return kb;
}

export function shadowingKeyboard(): InlineKeyboard {
  return new InlineKeyboard()
    .text("🔊 Nghe lại mẫu", cb.shadowAudio())
    .text("⏭️ Câu khác", cb.shadowNew())
    .row()
    .text("✅ Xong hôm nay", cb.shadowStop());
}
