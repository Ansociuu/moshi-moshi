import { KaiwaTrack, LearningPhase, ReviewRating } from "@prisma/client";
import { describe, expect, it } from "vitest";
import {
  assertCallbackSize,
  cb,
  parseReviewRatingCode,
} from "../src/bot/callback-data.js";

describe("Telegram callback_data protocol (<= 64 bytes)", () => {
  it("keeps all generated callback payloads well under 64 UTF-8 bytes", () => {
    const payloads = [
      cb.onboarding("N3_TO_N2_IT"),
      cb.onboarding("N2_SPRINT"),
      cb.onboarding("BEGINNER_N5"),
      cb.launch("sweep"),
      cb.launch("vocab"),
      cb.launch("review"),
      cb.launch("roadmap"),
      cb.launch("settings"),
      cb.launch("kaiwa"),
      cb.launch("shadow"),
      cb.sweep("k", 99),
      cb.sweep("r", 99),
      cb.sweep("rev", 99),
      cb.sweep("aud", 99),
      cb.sweep("stop"),
      cb.vocab("next", 99),
      cb.vocab("prev", 99),
      cb.vocab("skip", 99),
      cb.vocab("aud", 99),
      cb.vocab("exa", 99),
      cb.vocab("done"),
      cb.reviewShow(),
      cb.reviewAud(),
      cb.reviewMore(),
      cb.reviewRate(ReviewRating.AGAIN),
      cb.reviewRate(ReviewRating.HARD),
      cb.reviewRate(ReviewRating.GOOD),
      cb.reviewRate(ReviewRating.EASY),
      ...Object.values(LearningPhase).map((p) => cb.settingPhase(p)),
      ...Object.values(KaiwaTrack).map((t) => cb.settingTrack(t)),
      cb.settingRomaji(true),
      cb.settingRomaji(false),
      cb.settingCap(20),
      cb.settingNewLimit(15),
      cb.settingHideKaiwaText(true),
      cb.settingHideKaiwaText(false),
      ...Object.values(KaiwaTrack).map((t) => cb.kaiwaStart(t)),
      cb.kaiwaHint(),
      cb.kaiwaGuide(),
      cb.kaiwaPick(2),
      cb.kaiwaRevealText(),
      cb.kaiwaAudio(),
      cb.kaiwaEnd(),
      cb.kaiwaSavePhrase(2),
      cb.shadowNew(),
      cb.shadowAudio(),
      cb.shadowStop(),
      cb.deleteConfirm(),
      cb.deleteCancel(),
    ];

    for (const p of payloads) {
      expect(Buffer.byteLength(p, "utf8")).toBeLessThanOrEqual(64);
    }
  });

  it("throws when callback_data exceeds 64 bytes", () => {
    expect(() => assertCallbackSize("a".repeat(65))).toThrow(/exceeds 64 bytes/);
  });

  it("parses review rating codes round-trip", () => {
    expect(parseReviewRatingCode("1")).toBe(ReviewRating.AGAIN);
    expect(parseReviewRatingCode("2")).toBe(ReviewRating.HARD);
    expect(parseReviewRatingCode("3")).toBe(ReviewRating.GOOD);
    expect(parseReviewRatingCode("4")).toBe(ReviewRating.EASY);
    expect(parseReviewRatingCode("9")).toBeNull();
  });
});
