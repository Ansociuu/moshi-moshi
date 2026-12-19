import { DeliveryType, KaiwaTrack, LearningPhase, QuizType, type User } from "@prisma/client";
import { escapeHtml } from "../lib/html.js";
import type { TargetVocabPromptItem } from "../modules/ai/ai.provider.js";
import type {
  GuidedChoice,
  KaiwaHintItem,
  KaiwaOpeningOutput,
  KaiwaRecapOutput,
  KaiwaTurnOutput,
  ShadowingEvalOutput,
  ShadowingPromptOutput,
} from "../modules/ai/ai.schemas.js";
import type { VocabCardDetail } from "../modules/vocab/vocab.service.js";
import type { RoadmapStats } from "../modules/users/users.service.js";

const PHASE_LABELS: Record<LearningPhase, string> = {
  [LearningPhase.SWEEP_N5_N4]: "Quét lỗ hổng N5 → N4",
  [LearningPhase.SWEEP_N3]: "Củng cố & Quét N3",
  [LearningPhase.SPRINT_N2]: "Tăng tốc JLPT N2",
  [LearningPhase.JAPAN_WORK_PREP]: "Chuẩn bị IT tại Nhật",
  [LearningPhase.MAINTENANCE]: "Duy trì tổng hợp",
};

const TRACK_LABELS: Record<KaiwaTrack, string> = {
  [KaiwaTrack.IT_ENGINEERING]: "IT & Kỹ sư phần mềm",
  [KaiwaTrack.OFFICE_KEIGO]: "Công sở & Kính ngữ",
  [KaiwaTrack.DAILY_LIFE]: "Đời sống Nhật Bản",
  [KaiwaTrack.FREE_TOPIC]: "Chủ đề tự do",
};

export function formatPhaseLabel(phase: LearningPhase): string {
  return PHASE_LABELS[phase];
}

export function renderWelcomeMessage(displayName: string | null): string {
  const namePart = displayName ? ` ${escapeHtml(displayName)}` : "";
  return [
    `こんにちは${namePart}！<b>Moshi Moshi (もしもし)</b> đây 🌸`,
    `<i>毎日少しずつ – Mỗi ngày một chút.</i>`,
    ``,
    `Mình sẽ cùng bạn chinh phục lộ trình:`,
    `• 🎯 <b>Ôn chắc N5 → N4 → N3 → Đỗ JLPT N2 (07/2027)</b>`,
    `• 💻 <b>Chuẩn bị từ vựng &amp; phản xạ Kaiwa IT sang Nhật (01/2028)</b>`,
    ``,
    `Chọn nhanh lộ trình khởi đầu của bạn bên dưới nhé:`,
  ].join("\n");
}

export function renderHelpMessage(): string {
  return [
    `🌸 <b>Moshi Moshi 2.0 — Hướng dẫn nhanh</b>`,
    ``,
    `• /sweep — Quét lỗ hổng nhanh (lọc từ đã biết / cần ôn)`,
    `• /vocab — Học thẻ từ mới + Kanji Âm Hán Việt + Audio`,
    `• /review — Ôn tập thông minh FSRS (giới hạn chống ngợp)`,
    `• /roadmap — Xem tiến độ N5→N2 &amp; đếm ngược ngày thi`,
    `• /settings — Đổi giai đoạn, số thẻ/ngày, bật/tắt Romaji`,
    `• /kaiwa — Luyện nói Micro-Kaiwa Voice &amp; Text (IT &amp; Đời sống Nhật)`,
    `• /shadow — Luyện phát âm Shadowing 1 phút bằng giọng nói`,
    `• /delete_me — Xóa toàn bộ dữ liệu tài khoản`,
    ``,
    `<i>Nhớ nhé: bỏ lỡ một ngày cũng không sao, mình không bao giờ dồn bài đâu ✨</i>`,
  ].join("\n");
}

export function renderSweepCard(params: {
  detail: VocabCardDetail;
  index: number;
  total: number;
  revealed: boolean;
  showRomaji: boolean;
  knownCount: number;
  reviewCount: number;
}): string {
  const { detail, index, total, revealed, showRomaji, knownCount, reviewCount } = params;
  const { vocab, kanjiItems } = detail;

  const header = `⚡ <b>Quét lỗ hổng (${index + 1}/${total})</b> · <code>${vocab.jlptLevel}</code>`;
  const stats = `<i>Đã lọc: ✅ ${knownCount} biết chắc · 📌 ${reviewCount} cần ôn</i>`;

  if (!revealed) {
    return [
      header,
      ``,
      `👉 <b>${escapeHtml(vocab.word)}</b>`,
      ``,
      `Bạn đã nhớ chắc cách đọc &amp; nghĩa của từ này chưa?`,
      `<i>(Bấm "Hiện nghĩa" nếu muốn kiểm tra nhanh trước khi chọn)</i>`,
      ``,
      stats,
    ].join("\n");
  }

  const lines = [
    header,
    ``,
    `<b>${escapeHtml(vocab.word)}</b>（${escapeHtml(vocab.reading)}）${vocab.wordType ? ` · <i>${escapeHtml(vocab.wordType)}</i>` : ""}`,
  ];

  if (showRomaji && vocab.romaji) {
    lines.push(`🔤 <code>${escapeHtml(vocab.romaji)}</code>`);
  }

  if (vocab.hanViet) {
    lines.push(`🏮 <b>Hán Việt:</b> ${escapeHtml(vocab.hanViet)}`);
  }

  if (kanjiItems.length > 0) {
    for (const k of kanjiItems) {
      lines.push(
        `  • <code>${escapeHtml(k.character)}</code> (${escapeHtml(k.hanViet)}): ${escapeHtml(k.meaningVi)}`,
      );
    }
  }

  lines.push(`🇻🇳 <b>Nghĩa:</b> ${escapeHtml(vocab.meaningVi)}`);

  if (vocab.exampleJp && vocab.exampleVi) {
    lines.push(``);
    lines.push(`💬 ${escapeHtml(vocab.exampleJp)}`);
    lines.push(`<i>→ ${escapeHtml(vocab.exampleVi)}</i>`);
  }

  lines.push(``);
  lines.push(stats);

  return lines.join("\n");
}

export function renderSweepSummary(knownCount: number, reviewCount: number, phase: LearningPhase): string {
  const total = knownCount + reviewCount;
  return [
    `やった！<b>Hoàn thành lượt Quét lỗ hổng</b> ✨`,
    ``,
    `• Giai đoạn: <b>${escapeHtml(formatPhaseLabel(phase))}</b>`,
    `• Tổng từ vừa quét: <b>${total}</b>`,
    `• ✅ Biết chắc (đã bỏ qua): <b>${knownCount}</b>`,
    `• 📌 Đưa vào sổ ôn FSRS: <b>${reviewCount}</b>`,
    ``,
    reviewCount > 0
      ? `Khi nào sẵn sàng, bấm <b>Ôn tập FSRS</b> để khắc sâu ${reviewCount} từ vừa lọc nhé 🌸`
      : `Nền tảng giai đoạn này của bạn rất chắc rồi! Bấm <b>Quét tiếp</b> hoặc xem /roadmap nhé 🌸`,
  ].join("\n");
}

export function renderVocabCard(params: {
  detail: VocabCardDetail;
  index: number;
  total: number;
  showRomaji: boolean;
}): string {
  const { detail, index, total, showRomaji } = params;
  const { vocab, kanjiItems, wordFamily } = detail;

  const lines = [
    `📘 <b>Từ mới (${index + 1}/${total})</b> · <code>${vocab.jlptLevel}</code>`,
    ``,
    `<b>${escapeHtml(vocab.word)}</b>（${escapeHtml(vocab.reading)}）${vocab.wordType ? ` · <i>${escapeHtml(vocab.wordType)}</i>` : ""}`,
  ];

  if (showRomaji && vocab.romaji) {
    lines.push(`🔤 <code>${escapeHtml(vocab.romaji)}</code>`);
  }

  if (vocab.hanViet) {
    lines.push(`🏮 <b>Hán Việt:</b> ${escapeHtml(vocab.hanViet)}`);
  }

  if (kanjiItems.length > 0) {
    for (const k of kanjiItems) {
      lines.push(
        `  • <code>${escapeHtml(k.character)}</code> (${escapeHtml(k.hanViet)}): ${escapeHtml(k.meaningVi)}`,
      );
    }
  }

  lines.push(`🇻🇳 <b>Nghĩa:</b> ${escapeHtml(vocab.meaningVi)}`);

  if (vocab.exampleJp && vocab.exampleVi) {
    lines.push(``);
    lines.push(`💬 <b>Ví dụ:</b>`);
    lines.push(escapeHtml(vocab.exampleJp));
    lines.push(`<i>→ ${escapeHtml(vocab.exampleVi)}</i>`);
  }

  if (vocab.nuanceNote) {
    lines.push(``);
    lines.push(`💡 <i>${escapeHtml(vocab.nuanceNote)}</i>`);
  }

  if (wordFamily.length > 0) {
    const familyText = wordFamily
      .map(
        (w) =>
          `${escapeHtml(w.word)}${w.hanViet ? ` (${escapeHtml(w.hanViet)})` : ""}: ${escapeHtml(w.meaningVi)}`,
      )
      .join(" · ");
    lines.push(``);
    lines.push(`🔗 <b>Từ họ hàng:</b> ${familyText}`);
  }

  return lines.join("\n");
}

export function renderVocabComplete(total: number, skippedCount: number): string {
  return [
    `おつかれさま！<b>Bạn đã xem xong ${total} từ mới hôm nay</b> ✨`,
    skippedCount > 0 ? `<i>(Đã bỏ qua ${skippedCount} từ quen để tiết kiệm thời gian)</i>` : ``,
    ``,
    `Mỗi ngày một chút như vậy là rất tuyệt rồi 🌸 Bạn có thể ôn nhanh FSRS hoặc nghỉ ngơi hẹn gặp lại nhé!`,
  ]
    .filter((l, idx, arr) => !(l === "" && arr[idx - 1] === ""))
    .join("\n");
}

export function renderReviewFront(params: {
  detail: VocabCardDetail;
  quizType: QuizType;
  index: number;
  total: number;
}): string {
  const { detail, quizType, index, total } = params;
  const { vocab } = detail;

  const header = `🧠 <b>Ôn tập FSRS (${index + 1}/${total})</b> · <code>${vocab.jlptLevel}</code>`;

  if (quizType === QuizType.MEANING_TO_WORD) {
    return [
      header,
      ``,
      `Nhớ lại <b>từ tiếng Nhật &amp; cách đọc</b> cho nghĩa sau:`,
      ``,
      `🇻🇳 <b>${escapeHtml(vocab.meaningVi)}</b>`,
      vocab.hanViet ? `🏮 Gợi ý Hán Việt: <b>${escapeHtml(vocab.hanViet)}</b>` : ``,
      ``,
      `<i>Nhẩm trong đầu rồi bấm "Xem đáp án" nhé 🌸</i>`,
    ]
      .filter(Boolean)
      .join("\n");
  }

  return [
    header,
    ``,
    `Nhớ lại <b>cách đọc &amp; nghĩa</b> của từ sau:`,
    ``,
    `👉 <b>${escapeHtml(vocab.word)}</b>`,
    ``,
    `<i>Nhẩm trong đầu rồi bấm "Xem đáp án" nhé 🌸</i>`,
  ].join("\n");
}

export function renderReviewBack(params: {
  detail: VocabCardDetail;
  index: number;
  total: number;
  showRomaji: boolean;
}): string {
  const { detail, index, total, showRomaji } = params;
  const { vocab, kanjiItems } = detail;

  const lines = [
    `🧠 <b>Đáp án FSRS (${index + 1}/${total})</b> · <code>${vocab.jlptLevel}</code>`,
    ``,
    `<b>${escapeHtml(vocab.word)}</b>（${escapeHtml(vocab.reading)}）`,
  ];

  if (showRomaji && vocab.romaji) {
    lines.push(`🔤 <code>${escapeHtml(vocab.romaji)}</code>`);
  }

  if (vocab.hanViet) {
    lines.push(`🏮 <b>Hán Việt:</b> ${escapeHtml(vocab.hanViet)}`);
  }

  if (kanjiItems.length > 0) {
    const breakdown = kanjiItems
      .map((k) => `<code>${escapeHtml(k.character)}</code>(${escapeHtml(k.hanViet)})`)
      .join(" + ");
    lines.push(`🧩 ${breakdown}`);
  }

  lines.push(`🇻🇳 <b>Nghĩa:</b> ${escapeHtml(vocab.meaningVi)}`);

  if (vocab.exampleJp && vocab.exampleVi) {
    lines.push(``);
    lines.push(`💬 ${escapeHtml(vocab.exampleJp)}`);
    lines.push(`<i>→ ${escapeHtml(vocab.exampleVi)}</i>`);
  }

  lines.push(``);
  lines.push(`<i>Bạn nhớ từ này ở mức nào?</i>`);

  return lines.join("\n");
}

export function renderReviewSummary(params: {
  completedCount: number;
  againCount: number;
  remainingDue: number;
}): string {
  const { completedCount, againCount, remainingDue } = params;
  const remembered = Math.max(0, completedCount - againCount);
  const lines = [
    `やった！<b>Hoàn thành gói ôn tập FSRS</b> ✨`,
    ``,
    `• Đã ôn: <b>${completedCount}</b> thẻ`,
    `• Nhớ tốt: <b>${remembered}</b> · Cần gặp lại sớm: <b>${againCount}</b>`,
  ];

  if (remainingDue > 0) {
    lines.push(``);
    lines.push(
      `Bạn đã hoàn thành mục tiêu nhẹ nhàng hôm nay rồi 🌸 Nếu vẫn còn sức, bấm bên dưới để ôn thêm một lượt nhỏ nhé.`,
    );
  } else {
    lines.push(``);
    lines.push(`Hôm nay không còn thẻ đến hạn nào nữa — nghỉ ngơi thôi nào 🌸`);
  }

  return lines.join("\n");
}

export function renderRoadmapMessage(stats: RoadmapStats): string {
  const lines = [
    `🗺️ <b>Lộ trình Moshi Moshi 2.0</b>`,
    ``,
    `• Giai đoạn hiện tại: <b>${escapeHtml(formatPhaseLabel(stats.user.learningPhase))}</b>`,
  ];

  if (stats.daysToExam !== null) {
    lines.push(`• 🎯 Đếm ngược <b>JLPT N2 (07/2027)</b>: còn <b>${stats.daysToExam} ngày</b>`);
  }
  if (stats.daysToWork !== null) {
    lines.push(`• 🇯🇵 Đếm ngược <b>Sang Nhật làm IT (01/2028)</b>: còn <b>${stats.daysToWork} ngày</b>`);
  }

  lines.push(``);
  lines.push(`📊 <b>Tiến độ theo kho từ hiện có:</b>`);
  for (const lv of stats.levels) {
    const covered = lv.masteredBySweep + lv.inSrs;
    lines.push(
      `  • <b>${escapeHtml(lv.label)}</b>: ${covered}/${lv.total} từ (✅ ${lv.masteredBySweep} biết chắc · 🧠 ${lv.inSrs} đang FSRS)`,
    );
  }

  lines.push(``);
  lines.push(
    `🔔 Đến hạn ôn ngay: <b>${stats.totalDueNow}</b> thẻ · Tổng lượt ôn: <b>${stats.totalReviewsLogged}</b>`,
  );

  return lines.join("\n");
}

export function renderSettingsMessage(user: User): string {
  return [
    `⚙️ <b>Cấu hình học tập của bạn</b>`,
    ``,
    `• Giai đoạn: <b>${escapeHtml(formatPhaseLabel(user.learningPhase))}</b>`,
    `• Số từ mới/ngày: <b>${user.dailyNewLimit}</b> · Quét/lượt: <b>${user.dailySweepLimit}</b>`,
    `• Giới hạn ôn FSRS/phiên: <b>${user.dailyReviewCap} thẻ</b>`,
    `• Hiển thị Romaji: <b>${user.showRomaji ? "Đang bật" : "Đang ẩn (Khuyên dùng)"}</b>`,
    `• Nghe Kaiwa trước (ẩn chữ Nhật): <b>${user.hideKaiwaTextFirst ? "Đang bật (Thử thách nghe)" : "Đang tắt"}</b>`,
    `• Chủ đề Kaiwa ưu tiên: <b>${escapeHtml(TRACK_LABELS[user.preferredKaiwaTrack])}</b>`,
    `• Lịch đẩy tự động: Sáng <code>${escapeHtml(user.dailyVocabTime)}</code> · Tối <code>${escapeHtml(user.dailyKaiwaTime)}</code> (${escapeHtml(user.timezone)})`,
    ``,
    `Bấm các nút bên dưới để chỉnh nhanh:`,
  ].join("\n");
}

export function renderMorningDeliveryMessage(params: {
  deliveryType: DeliveryType;
  itemCount: number;
  dueReviewCount: number;
  phase: LearningPhase;
}): string {
  const { deliveryType, itemCount, dueReviewCount, phase } = params;
  const lines = [`おはようございます！☀️ <b>Moshi Moshi ghé thăm buổi sáng đây!</b>`, ``];

  if (deliveryType === DeliveryType.DAILY_SWEEP && itemCount > 0) {
    lines.push(
      `⚡ Hôm nay mình đã chuẩn bị <b>${itemCount} từ</b> cho lượt <b>${escapeHtml(formatPhaseLabel(phase))}</b> (mất khoảng 2–3 phút).`,
    );
  } else if (itemCount > 0) {
    lines.push(
      `📘 Hôm nay mình có <b>${itemCount} từ mới</b> kèm Kanji Hán Việt cho giai đoạn <b>${escapeHtml(formatPhaseLabel(phase))}</b>.`,
    );
  }

  if (dueReviewCount > 0) {
    lines.push(`🧠 Có <b>${dueReviewCount} thẻ</b> sẵn sàng ôn FSRS (mỗi phiên chỉ mở gọn nhẹ).`);
  }

  lines.push(``);
  lines.push(`<i>毎日少しずつ — Khi nào rảnh vài phút, bấm nút bên dưới để bắt đầu nhé 🌸</i>`);

  return lines.join("\n");
}

export function renderEveningKaiwaDeliveryMessage(track: KaiwaTrack): string {
  return [
    `こんばんは！🌙 <b>Đến giờ luyện phản xạ Kaiwa buổi tối rồi!</b>`,
    ``,
    `💬 Hôm nay mình thử một tình huống ngắn <b>3–4 lượt thoại</b> chủ đề <b>${escapeHtml(TRACK_LABELS[track])}</b> nhé (mất khoảng 3 phút).`,
    `🎙️ Bạn có thể nhấn giữ nút <b>Mic Telegram để nói trực tiếp</b>, gõ chữ, hoặc bấm <b>Chọn nhanh</b> khi đang bận tay.`,
    ``,
    `<i>毎日少しずつ — Sẵn sàng thì bấm nút bên dưới nhé 🌸</i>`,
  ].join("\n");
}

export function renderKaiwaTrackPicker(preferredTrack: KaiwaTrack): string {
  return [
    `💬 <b>Micro-Kaiwa Voice &amp; Text (3–4 lượt thoại)</b>`,
    ``,
    `Moshi Moshi sẽ tự động gài <b>2–3 từ vựng vừa học hoặc hay quên trong SRS</b> vào tình huống thực tế.`,
    `• Chủ đề mặc định hiện tại: <b>${escapeHtml(TRACK_LABELS[preferredTrack])}</b>`,
    ``,
    `Chọn chủ đề bạn muốn luyện ngay bây giờ:`,
  ].join("\n");
}

export function renderKaiwaOpeningCard(params: {
  opening: KaiwaOpeningOutput;
  targetWords: TargetVocabPromptItem[];
  maxTurns: number;
  hideText: boolean;
}): string {
  const { opening, targetWords, maxTurns, hideText } = params;
  const lines = [
    `💬 <b>${escapeHtml(opening.scenarioTitle)}</b> · <i>Lượt 1/${maxTurns}</i>`,
    ``,
    `🎬 <b>Bối cảnh:</b> ${escapeHtml(opening.scenarioBriefVi)}`,
    `👤 <b>Đối phương:</b> ${escapeHtml(opening.aiRoleDesc)}`,
  ];

  if (targetWords.length > 0) {
    const chips = targetWords
      .map((w) => `<code>${escapeHtml(w.word)}</code> (${escapeHtml(w.meaningVi)})`)
      .join(" · ");
    lines.push(`🎯 <b>Từ mục tiêu:</b> ${chips}`);
  }

  lines.push(``);
  lines.push(`━━━━━━━━━━━━━━`);

  if (hideText) {
    lines.push(`🎧 <b>Chế độ thử thách nghe:</b> Hãy nghe audio bên dưới rồi trả lời nhé!`);
    lines.push(`<i>(Bấm "👀 Hiện chữ Nhật" nếu muốn xem phụ đề)</i>`);
  } else {
    lines.push(`🗣️ <b>Đối phương nói:</b>`);
    lines.push(`<b>${escapeHtml(opening.openingJp)}</b>`);
    lines.push(`<i>(${escapeHtml(opening.openingVi)})</i>`);
  }

  lines.push(``);
  lines.push(`🎙️ <i>Nhấn giữ nút Mic Telegram để nói tiếng Nhật, hoặc gõ câu trả lời của bạn!</i>`);

  return lines.join("\n");
}

export function renderKaiwaTurnCard(params: {
  scenarioTitle: string;
  turnNumber: number;
  maxTurns: number;
  output: KaiwaTurnOutput;
  newlyUsedWords: string[];
  wasVoice: boolean;
  hideText: boolean;
  completed: boolean;
}): string {
  const {
    scenarioTitle,
    turnNumber,
    maxTurns,
    output,
    newlyUsedWords,
    wasVoice,
    hideText,
    completed,
  } = params;

  const lines = [
    `💬 <b>${escapeHtml(scenarioTitle)}</b> · <i>Lượt ${turnNumber}/${maxTurns}</i>`,
    ``,
    `${wasVoice ? "🎙️ <b>Bạn nói:</b>" : "✍️ <b>Bạn trả lời:</b>"} ${escapeHtml(output.transcriptJp)}`,
    `🇻🇳 <b>Nghĩa:</b> <i>${escapeHtml(output.transcriptVi)}</i>`,
    `✨ <b>Nhận xét:</b> ${escapeHtml(output.feedbackVi)}`,
  ];

  if (output.naturalSuggestionJp) {
    lines.push(`💡 <b>Tự nhiên kiểu Nhật:</b> <code>${escapeHtml(output.naturalSuggestionJp)}</code>`);
    if (output.naturalSuggestionVi) {
      lines.push(`   <i>→ ${escapeHtml(output.naturalSuggestionVi)}</i>`);
    }
  }

  if (newlyUsedWords.length > 0) {
    lines.push(
      `🎯 <b>Đã dùng chuẩn từ mục tiêu:</b> ${newlyUsedWords.map((w) => `<code>${escapeHtml(w)}</code>`).join(", ")} ✨`,
    );
  }

  lines.push(``);
  lines.push(`━━━━━━━━━━━━━━`);

  if (hideText && !completed) {
    lines.push(`🎧 <b>Đối phương đã phản hồi bằng audio bên dưới!</b>`);
    lines.push(`<i>(Bấm "👀 Hiện chữ Nhật" nếu cần xem phụ đề)</i>`);
  } else {
    lines.push(`🗣️ <b>Đối phương đáp:</b>`);
    lines.push(`<b>${escapeHtml(output.botReplyJp)}</b>`);
    lines.push(`<i>(${escapeHtml(output.botReplyVi)})</i>`);
  }

  if (!completed) {
    lines.push(``);
    lines.push(`🎙️ <i>Tiếp tục gửi Voice hoặc gõ tiếng Nhật cho lượt kế tiếp nhé!</i>`);
  }

  return lines.join("\n");
}

const NUMBER_BADGES = ["1️⃣", "2️⃣", "3️⃣", "4️⃣"];

export function renderKaiwaHintsMessage(hints: ReadonlyArray<KaiwaHintItem | string>): string {
  const lines = [`💡 <b>Gợi ý ngữ pháp &amp; cách đặt câu</b>`];

  hints.forEach((item, idx) => {
    const badge = NUMBER_BADGES[idx] ?? `${idx + 1}.`;
    lines.push(``);
    if (typeof item === "string") {
      lines.push(`${badge} ${escapeHtml(item)}`);
      return;
    }

    lines.push(`${badge} <b>Khung mẫu:</b> <code>${escapeHtml(item.patternJp)}</code>`);
    lines.push(`📐 <b>Ngữ pháp:</b> ${escapeHtml(item.grammarVi)}`);
    lines.push(`💬 <b>Câu mẫu:</b> <b>${escapeHtml(item.sampleJp)}</b>`);
    lines.push(`📖 <code>${escapeHtml(item.sampleReading)}</code>`);
    lines.push(`🇻🇳 <i>${escapeHtml(item.sampleVi)}</i>`);
  });

  lines.push(``);
  lines.push(`<i>🎙️ Mẹo: Bạn cứ thay từ vào khung mẫu trên rồi nhấn giữ Mic đọc thử hoặc gõ lại nhé 🌸</i>`);
  return lines.join("\n");
}

export function renderKaiwaGuidedChoicesMessage(
  choices: ReadonlyArray<GuidedChoice | string>,
): string {
  const lines = [`🔘 <b>Chọn nhanh câu trả lời (hoặc tự đọc theo bằng Mic nhé!)</b>`];

  choices.forEach((choice, idx) => {
    const badge = NUMBER_BADGES[idx] ?? `${idx + 1}.`;
    lines.push(``);
    if (typeof choice === "string") {
      lines.push(`${badge} <b>${escapeHtml(choice)}</b>`);
      return;
    }

    lines.push(`${badge} <b>${escapeHtml(choice.jp)}</b>`);
    lines.push(`📖 <code>${escapeHtml(choice.reading)}</code>`);
    lines.push(`🇻🇳 <i>${escapeHtml(choice.vi)}</i>`);
    lines.push(`🏷️ <i>${escapeHtml(choice.nuanceVi)}</i>`);
  });

  lines.push(``);
  lines.push(`<i>👇 Bấm nút bên dưới để chọn nhanh câu tương ứng nhé 🌸</i>`);
  return lines.join("\n");
}

export function renderKaiwaRecapCard(recap: KaiwaRecapOutput): string {
  const lines = [
    `🎉 <b>Recap Card — Tổng kết Kaiwa</b> ✨`,
    ``,
    `🌸 ${escapeHtml(recap.summaryVi)}`,
    `👏 <b>Điểm mạnh:</b> ${escapeHtml(recap.strengthVi)}`,
    `💎 <b>Mẹo nhớ hôm nay:</b> ${escapeHtml(recap.keyTakeawayVi)}`,
  ];

  if (recap.saveablePhrases.length > 0) {
    lines.push(``);
    lines.push(`📌 <b>Cụm từ đắt giá (bấm nút bên dưới để lưu 1 chạm vào SRS):</b>`);
    for (const p of recap.saveablePhrases) {
      const hv = p.hanViet ? ` [${escapeHtml(p.hanViet)}]` : "";
      lines.push(
        `  • <b>${escapeHtml(p.word)}</b>（${escapeHtml(p.reading)}）${hv}: ${escapeHtml(p.meaningVi)}`,
      );
    }
  }

  return lines.join("\n");
}

export function renderShadowingCard(prompt: ShadowingPromptOutput): string {
  return [
    `🎙️ <b>Shadowing 1 phút — Luyện miệng &amp; ngữ điệu</b>`,
    ``,
    `📌 <b>Ngữ cảnh:</b> ${escapeHtml(prompt.contextVi)}`,
    ``,
    `🗣️ <b>${escapeHtml(prompt.sentenceJp)}</b>`,
    `📖 <code>${escapeHtml(prompt.sentenceReading)}</code>`,
    `🇻🇳 <i>${escapeHtml(prompt.sentenceVi)}</i>`,
    ``,
    `💡 <b>Chú ý phát âm:</b> ${escapeHtml(prompt.pronunciationTipVi)}`,
    ``,
    `🎧 <i>Nghe audio mẫu bên dưới rồi nhấn giữ nút Mic đọc nhại lại câu trên nhé!</i>`,
  ].join("\n");
}

export function renderShadowingResultCard(evalRes: ShadowingEvalOutput): string {
  const badge =
    evalRes.scoreLabel === "EXCELLENT"
      ? "🌟 Xuất sắc!"
      : evalRes.scoreLabel === "GOOD"
        ? "✨ Rất tốt!"
        : "🌸 Đang tiến bộ!";

  return [
    `🎙️ <b>Kết quả Shadowing</b> · <b>${badge}</b>`,
    ``,
    `👂 <b>Moshi Moshi nghe được:</b> <code>${escapeHtml(evalRes.heardJp)}</code>`,
    `👏 <b>Điểm tốt:</b> ${escapeHtml(evalRes.praiseVi)}`,
    `💡 <b>Góp ý nhỏ:</b> ${escapeHtml(evalRes.fixTipVi)}`,
    ``,
    evalRes.retryRecommended
      ? `<i>Bạn gửi thêm 1 đoạn voice thử lại ngay câu này hoặc bấm "Câu khác" nhé 🌸</i>`
      : `<i>Đọc mượt rồi! Bạn có thể bấm "Câu khác" để luyện tiếp hoặc nghỉ ngơi ✨</i>`,
  ].join("\n");
}
