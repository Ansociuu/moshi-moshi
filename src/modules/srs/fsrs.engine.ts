import { FsrsState, ReviewRating } from "@prisma/client";
import {
  createEmptyCard,
  fsrs,
  generatorParameters,
  Rating,
  State,
  type Card,
  type Grade,
} from "ts-fsrs";

export interface UserVocabFsrsFields {
  fsrsState: FsrsState;
  dueAt: Date | null;
  stability: number;
  difficulty: number;
  elapsedDays: number;
  scheduledDays: number;
  learningSteps: number;
  reps: number;
  lapses: number;
  lastReviewAt: Date | null;
}

export interface FsrsIntervalPreview {
  AGAIN: string;
  HARD: string;
  GOOD: string;
  EASY: string;
}

export interface FsrsReviewOutcome {
  nextCardFields: UserVocabFsrsFields;
  stateBefore: FsrsState;
  stateAfter: FsrsState;
  stabilityAfter: number;
  difficultyAfter: number;
  scheduledDays: number;
}

const fsrsInstance = fsrs(
  generatorParameters({
    request_retention: 0.9,
    enable_short_term: true,
    enable_fuzz: false,
  }),
);

export function prismaStateToFsrs(state: FsrsState): State {
  switch (state) {
    case FsrsState.NEW:
      return State.New;
    case FsrsState.LEARNING:
      return State.Learning;
    case FsrsState.REVIEW:
      return State.Review;
    case FsrsState.RELEARNING:
      return State.Relearning;
  }
}

export function fsrsStateToPrisma(state: State): FsrsState {
  switch (state) {
    case State.New:
      return FsrsState.NEW;
    case State.Learning:
      return FsrsState.LEARNING;
    case State.Review:
      return FsrsState.REVIEW;
    case State.Relearning:
      return FsrsState.RELEARNING;
  }
}

export function prismaRatingToGrade(rating: ReviewRating): Grade {
  switch (rating) {
    case ReviewRating.AGAIN:
      return Rating.Again;
    case ReviewRating.HARD:
      return Rating.Hard;
    case ReviewRating.GOOD:
      return Rating.Good;
    case ReviewRating.EASY:
      return Rating.Easy;
  }
}

export function userVocabToFsrsCard(fields: UserVocabFsrsFields, now: Date): Card {
  if (fields.fsrsState === FsrsState.NEW && fields.reps === 0 && !fields.lastReviewAt) {
    return createEmptyCard(now);
  }
  return {
    due: fields.dueAt ?? now,
    stability: fields.stability,
    difficulty: fields.difficulty,
    elapsed_days: fields.elapsedDays,
    scheduled_days: fields.scheduledDays,
    learning_steps: fields.learningSteps,
    reps: fields.reps,
    lapses: fields.lapses,
    state: prismaStateToFsrs(fields.fsrsState),
    last_review: fields.lastReviewAt ?? undefined,
  };
}

export function formatShortInterval(due: Date, now: Date): string {
  const diffMinutes = Math.max(1, Math.round((due.getTime() - now.getTime()) / 60_000));
  if (diffMinutes < 60) {
    return `${diffMinutes}m`;
  }
  const diffHours = Math.round(diffMinutes / 60);
  if (diffHours < 24) {
    return `${diffHours}h`;
  }
  const diffDays = Math.round(diffHours / 24);
  if (diffDays < 30) {
    return `${diffDays}d`;
  }
  const diffMonths = Math.round(diffDays / 30);
  return `${diffMonths}mo`;
}

export function previewFsrsIntervals(
  fields: UserVocabFsrsFields,
  now: Date = new Date(),
): FsrsIntervalPreview {
  const card = userVocabToFsrsCard(fields, now);
  const preview = fsrsInstance.repeat(card, now);

  return {
    AGAIN: formatShortInterval(preview[Rating.Again].card.due, now),
    HARD: formatShortInterval(preview[Rating.Hard].card.due, now),
    GOOD: formatShortInterval(preview[Rating.Good].card.due, now),
    EASY: formatShortInterval(preview[Rating.Easy].card.due, now),
  };
}

export function applyFsrsReview(
  fields: UserVocabFsrsFields,
  rating: ReviewRating,
  now: Date = new Date(),
): FsrsReviewOutcome {
  const card = userVocabToFsrsCard(fields, now);
  const grade = prismaRatingToGrade(rating);
  const result = fsrsInstance.next(card, now, grade);
  const next = result.card;
  const stateAfter = fsrsStateToPrisma(next.state);

  return {
    nextCardFields: {
      fsrsState: stateAfter,
      dueAt: next.due,
      stability: next.stability,
      difficulty: next.difficulty,
      elapsedDays: next.elapsed_days,
      scheduledDays: next.scheduled_days,
      learningSteps: next.learning_steps,
      reps: next.reps,
      lapses: next.lapses,
      lastReviewAt: next.last_review ?? now,
    },
    stateBefore: fields.fsrsState,
    stateAfter,
    stabilityAfter: next.stability,
    difficultyAfter: next.difficulty,
    scheduledDays: next.scheduled_days,
  };
}
