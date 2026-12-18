import {
  FsrsState,
  QuizType,
  type PrismaClient,
  type ReviewRating,
  type UserVocabulary,
} from "@prisma/client";
import { applyFsrsReview, previewFsrsIntervals, type FsrsIntervalPreview } from "./fsrs.engine.js";

export interface DueReviewBatch {
  items: Array<{
    userVocabularyId: string;
    vocabularyId: string;
    quizType: QuizType;
  }>;
  totalDue: number;
}

const HAS_KANJI_REGEX = /[\u4e00-\u9faf\u3400-\u4dbf]/;

export function pickQuizType(word: string, reps: number): QuizType {
  const hasKanji = HAS_KANJI_REGEX.test(word);
  if (reps === 0) {
    return hasKanji ? QuizType.KANJI_TO_MEANING : QuizType.MEANING_TO_WORD;
  }
  if (reps % 3 === 1) {
    return QuizType.MEANING_TO_WORD;
  }
  return hasKanji ? QuizType.KANJI_TO_MEANING : QuizType.MEANING_TO_WORD;
}

export class SrsService {
  constructor(private readonly prisma: PrismaClient) {}

  async getDueReviewBatch(
    userId: string,
    cap: number,
    now: Date = new Date(),
  ): Promise<DueReviewBatch> {
    const where = {
      userId,
      isSuspended: false,
      isMasteredBySweep: false,
      OR: [{ dueAt: { lte: now } }, { fsrsState: FsrsState.NEW }],
    };

    const [totalDue, rows] = await Promise.all([
      this.prisma.userVocabulary.count({ where }),
      this.prisma.userVocabulary.findMany({
        where,
        include: {
          vocabulary: {
            select: { id: true, word: true },
          },
        },
        orderBy: [{ lapses: "desc" }, { dueAt: "asc" }, { firstSeenAt: "asc" }],
        take: cap,
      }),
    ]);

    return {
      totalDue,
      items: rows.map((row) => ({
        userVocabularyId: row.id,
        vocabularyId: row.vocabularyId,
        quizType: pickQuizType(row.vocabulary.word, row.reps),
      })),
    };
  }

  async getUserVocabForReview(
    userId: string,
    userVocabularyId: string,
  ): Promise<{ uv: UserVocabulary; preview: FsrsIntervalPreview } | null> {
    const uv = await this.prisma.userVocabulary.findFirst({
      where: { id: userVocabularyId, userId },
    });
    if (!uv) return null;
    const preview = previewFsrsIntervals(uv);
    return { uv, preview };
  }

  async submitReview(params: {
    userId: string;
    userVocabularyId: string;
    rating: ReviewRating;
    quizType: QuizType;
    responseTimeMs?: number;
    now?: Date;
  }): Promise<{ nextDueAt: Date; scheduledDays: number }> {
    const now = params.now ?? new Date();

    const uv = await this.prisma.userVocabulary.findFirst({
      where: { id: params.userVocabularyId, userId: params.userId },
    });
    if (!uv) {
      throw new Error("UserVocabulary record not found for this user");
    }

    const outcome = applyFsrsReview(uv, params.rating, now);

    await this.prisma.$transaction([
      this.prisma.userVocabulary.update({
        where: { id: uv.id },
        data: {
          fsrsState: outcome.nextCardFields.fsrsState,
          dueAt: outcome.nextCardFields.dueAt,
          stability: outcome.nextCardFields.stability,
          difficulty: outcome.nextCardFields.difficulty,
          elapsedDays: outcome.nextCardFields.elapsedDays,
          scheduledDays: outcome.nextCardFields.scheduledDays,
          learningSteps: outcome.nextCardFields.learningSteps,
          reps: outcome.nextCardFields.reps,
          lapses: outcome.nextCardFields.lapses,
          lastReviewAt: outcome.nextCardFields.lastReviewAt,
        },
      }),
      this.prisma.reviewLog.create({
        data: {
          userId: params.userId,
          userVocabularyId: uv.id,
          rating: params.rating,
          quizType: params.quizType,
          stateBefore: outcome.stateBefore,
          stateAfter: outcome.stateAfter,
          stabilityAfter: outcome.stabilityAfter,
          difficultyAfter: outcome.difficultyAfter,
          scheduledDays: outcome.scheduledDays,
          responseTimeMs: params.responseTimeMs ?? null,
          reviewedAt: now,
        },
      }),
    ]);

    return {
      nextDueAt: outcome.nextCardFields.dueAt ?? now,
      scheduledDays: outcome.scheduledDays,
    };
  }
}
