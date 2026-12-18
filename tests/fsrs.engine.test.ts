import { FsrsState, ReviewRating } from "@prisma/client";
import { describe, expect, it } from "vitest";
import {
  applyFsrsReview,
  previewFsrsIntervals,
  type UserVocabFsrsFields,
} from "../src/modules/srs/fsrs.engine.js";

function makeNewCard(): UserVocabFsrsFields {
  return {
    fsrsState: FsrsState.NEW,
    dueAt: null,
    stability: 0,
    difficulty: 0,
    elapsedDays: 0,
    scheduledDays: 0,
    learningSteps: 0,
    reps: 0,
    lapses: 0,
    lastReviewAt: null,
  };
}

describe("FSRS Engine (ts-fsrs v5)", () => {
  it("generates human-readable preview intervals for all 4 ratings", () => {
    const now = new Date("2026-12-19T01:00:00.000Z");
    const preview = previewFsrsIntervals(makeNewCard(), now);

    expect(preview.AGAIN).toMatch(/^\d+(m|h|d|mo)$/);
    expect(preview.HARD).toMatch(/^\d+(m|h|d|mo)$/);
    expect(preview.GOOD).toMatch(/^\d+(m|h|d|mo)$/);
    expect(preview.EASY).toMatch(/^\d+(m|h|d|mo)$/);
  });

  it("advances a NEW card on EASY into REVIEW state with future dueAt", () => {
    const now = new Date("2026-12-19T01:00:00.000Z");
    const outcome = applyFsrsReview(makeNewCard(), ReviewRating.EASY, now);

    expect(outcome.stateBefore).toBe(FsrsState.NEW);
    expect(outcome.stateAfter).toBe(FsrsState.REVIEW);
    expect(outcome.nextCardFields.reps).toBe(1);
    expect(outcome.nextCardFields.lapses).toBe(0);
    expect(outcome.nextCardFields.stability).toBeGreaterThan(0);
    expect(outcome.nextCardFields.dueAt).not.toBeNull();
    expect(outcome.nextCardFields.dueAt!.getTime()).toBeGreaterThan(now.getTime());
  });

  it("increments lapses when rating AGAIN on a REVIEW card", () => {
    const t0 = new Date("2026-12-19T01:00:00.000Z");
    const first = applyFsrsReview(makeNewCard(), ReviewRating.EASY, t0);
    expect(first.stateAfter).toBe(FsrsState.REVIEW);

    const t1 = new Date(t0.getTime() + 5 * 86_400_000);
    const lapsed = applyFsrsReview(first.nextCardFields, ReviewRating.AGAIN, t1);

    expect(lapsed.stateBefore).toBe(FsrsState.REVIEW);
    expect(lapsed.stateAfter).toBe(FsrsState.RELEARNING);
    expect(lapsed.nextCardFields.lapses).toBe(1);
    expect(lapsed.nextCardFields.reps).toBe(2);
  });
});
