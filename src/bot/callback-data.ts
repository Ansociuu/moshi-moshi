import { ReviewRating, type KaiwaTrack, type LearningPhase } from "@prisma/client";

const MAX_CALLBACK_BYTES = 64;

export function assertCallbackSize(data: string): string {
  const bytes = Buffer.byteLength(data, "utf8");
  if (bytes > MAX_CALLBACK_BYTES) {
    throw new Error(`Telegram callback_data exceeds 64 bytes (${bytes}): "${data}"`);
  }
  return data;
}

export const cb = {
  onboarding: (preset: "N3_TO_N2_IT" | "N2_SPRINT" | "BEGINNER_N5"): string =>
    assertCallbackSize(`ob:${preset}`),

  launch: (
    target: "sweep" | "vocab" | "review" | "roadmap" | "settings" | "kaiwa" | "shadow",
  ): string => assertCallbackSize(`go:${target}`),

  sweep: (action: "k" | "r" | "rev" | "aud" | "stop", idx: number = 0): string =>
    assertCallbackSize(action === "stop" ? "sw:stop" : `sw:${action}:${idx}`),

  vocab: (action: "prev" | "next" | "skip" | "aud" | "exa" | "done", idx: number = 0): string =>
    assertCallbackSize(action === "done" ? "vc:done" : `vc:${action}:${idx}`),

  reviewShow: (): string => assertCallbackSize("rv:show"),
  reviewAud: (): string => assertCallbackSize("rv:aud"),
  reviewMore: (): string => assertCallbackSize("rv:more"),
  reviewRate: (rating: ReviewRating): string => {
    const codeMap: Record<ReviewRating, number> = {
      [ReviewRating.AGAIN]: 1,
      [ReviewRating.HARD]: 2,
      [ReviewRating.GOOD]: 3,
      [ReviewRating.EASY]: 4,
    };
    return assertCallbackSize(`rv:rate:${codeMap[rating]}`);
  },

  settingPhase: (phase: LearningPhase): string => assertCallbackSize(`st:phase:${phase}`),
  settingRomaji: (enabled: boolean): string => assertCallbackSize(`st:romaji:${enabled ? 1 : 0}`),
  settingTrack: (track: KaiwaTrack): string => assertCallbackSize(`st:track:${track}`),
  settingCap: (cap: number): string => assertCallbackSize(`st:cap:${cap}`),
  settingNewLimit: (limit: number): string => assertCallbackSize(`st:new:${limit}`),
  settingHideKaiwaText: (hide: boolean): string =>
    assertCallbackSize(`st:hidekw:${hide ? 1 : 0}`),

  kaiwaStart: (track: KaiwaTrack): string => assertCallbackSize(`kw:start:${track}`),
  kaiwaHint: (): string => assertCallbackSize("kw:hint"),
  kaiwaGuide: (): string => assertCallbackSize("kw:guide"),
  kaiwaPick: (idx: number): string => assertCallbackSize(`kw:pick:${idx}`),
  kaiwaRevealText: (): string => assertCallbackSize("kw:text"),
  kaiwaAudio: (): string => assertCallbackSize("kw:aud"),
  kaiwaEnd: (): string => assertCallbackSize("kw:end"),
  kaiwaSavePhrase: (idx: number): string => assertCallbackSize(`kw:save:${idx}`),

  shadowNew: (): string => assertCallbackSize("sh:new"),
  shadowAudio: (): string => assertCallbackSize("sh:aud"),
  shadowStop: (): string => assertCallbackSize("sh:stop"),

  deleteConfirm: (): string => assertCallbackSize("del:confirm"),
  deleteCancel: (): string => assertCallbackSize("del:cancel"),
};

export function parseReviewRatingCode(code: string): ReviewRating | null {
  switch (code) {
    case "1":
      return ReviewRating.AGAIN;
    case "2":
      return ReviewRating.HARD;
    case "3":
      return ReviewRating.GOOD;
    case "4":
      return ReviewRating.EASY;
    default:
      return null;
  }
}
