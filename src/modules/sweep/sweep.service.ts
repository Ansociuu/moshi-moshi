import { FsrsState, type LearningPhase, type PrismaClient, type Vocabulary } from "@prisma/client";
import { getPhaseVocabFilter } from "../vocab/vocab.service.js";

export type SweepDecision = "KNOWN" | "REVIEW";

export class SweepService {
  constructor(private readonly prisma: PrismaClient) {}

  async getSweepBatch(
    userId: string,
    phase: LearningPhase,
    limit: number,
  ): Promise<Vocabulary[]> {
    const phaseFilter = getPhaseVocabFilter(phase);

    return this.prisma.vocabulary.findMany({
      where: {
        scopeKey: "GLOBAL",
        isActive: true,
        AND: [phaseFilter],
        userProgress: {
          none: { userId },
        },
      },
      orderBy: [{ frequencyRank: "asc" }, { createdAt: "asc" }],
      take: limit,
    });
  }

  async recordDecision(
    userId: string,
    vocabularyId: string,
    decision: SweepDecision,
    now: Date = new Date(),
  ): Promise<void> {
    if (decision === "KNOWN") {
      await this.prisma.userVocabulary.upsert({
        where: {
          userId_vocabularyId: { userId, vocabularyId },
        },
        create: {
          userId,
          vocabularyId,
          fsrsState: FsrsState.REVIEW,
          dueAt: null,
          isMasteredBySweep: true,
          isSuspended: false,
        },
        update: {
          fsrsState: FsrsState.REVIEW,
          dueAt: null,
          isMasteredBySweep: true,
          isSuspended: false,
        },
      });
      return;
    }

    await this.prisma.userVocabulary.upsert({
      where: {
        userId_vocabularyId: { userId, vocabularyId },
      },
      create: {
        userId,
        vocabularyId,
        fsrsState: FsrsState.NEW,
        dueAt: now,
        isMasteredBySweep: false,
        isSuspended: false,
      },
      update: {
        fsrsState: FsrsState.NEW,
        dueAt: now,
        isMasteredBySweep: false,
        isSuspended: false,
      },
    });
  }
}
