import {
  DeliveryType,
  LearningPhase,
  LearningStatus,
  Prisma,
  TransportStatus,
  type KaiwaTrack,
  type PrismaClient,
  type User,
} from "@prisma/client";
import type { AppLogger } from "../../lib/logger.js";
import { getLocalDateParts, isWithinDeliveryWindow } from "../../lib/timezone.js";
import { getPhaseVocabFilter } from "../vocab/vocab.service.js";

export interface DailyDispatchPayload {
  deliveryId: string;
  telegramId: bigint;
  deliveryType: DeliveryType;
  itemCount: number;
  dueReviewCount: number;
  phase: LearningPhase;
}

export interface EveningKaiwaDispatchPayload {
  deliveryId: string;
  telegramId: bigint;
  preferredTrack: KaiwaTrack;
  phase: LearningPhase;
}

export interface DailyMessageSender {
  sendDailyMorningPrompt(
    payload: DailyDispatchPayload,
  ): Promise<{ chatId: bigint; messageId: number }>;
  sendDailyEveningKaiwaPrompt?: (
    payload: EveningKaiwaDispatchPayload,
  ) => Promise<{ chatId: bigint; messageId: number }>;
}

export interface SchedulerTickSummary {
  scannedUsers: number;
  createdDeliveries: number;
  sentDeliveries: number;
  retriedDeliveries: number;
  failedDeliveries: number;
}

const MAX_RETRIES = 3;

export function resolveMorningDeliveryType(phase: LearningPhase): DeliveryType {
  if (phase === LearningPhase.SWEEP_N5_N4 || phase === LearningPhase.SWEEP_N3) {
    return DeliveryType.DAILY_SWEEP;
  }
  return DeliveryType.DAILY_VOCAB;
}

export function isPrismaUniqueError(error: unknown): boolean {
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    return error.code === "P2002";
  }
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: unknown }).code === "P2002"
  );
}

export class SchedulerService {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly sender: DailyMessageSender,
    private readonly logger: AppLogger,
  ) {}

  async runTick(now: Date = new Date()): Promise<SchedulerTickSummary> {
    const summary: SchedulerTickSummary = {
      scannedUsers: 0,
      createdDeliveries: 0,
      sentDeliveries: 0,
      retriedDeliveries: 0,
      failedDeliveries: 0,
    };

    const activeUsers = await this.prisma.user.findMany({
      where: { isActive: true },
    });
    summary.scannedUsers = activeUsers.length;

    for (const user of activeUsers) {
      await this.processUserMorning(user, now, summary);
      await this.processUserEveningKaiwa(user, now, summary);
    }

    return summary;
  }

  private async processUserMorning(
    user: User,
    now: Date,
    summary: SchedulerTickSummary,
  ): Promise<void> {
    const { localDateUtc, localHHMM } = getLocalDateParts(now, user.timezone);
    if (!isWithinDeliveryWindow(localHHMM, user.dailyVocabTime, "22:00")) {
      return;
    }

    const deliveryType = resolveMorningDeliveryType(user.learningPhase);

    const existing = await this.prisma.dailyDelivery.findUnique({
      where: {
        userId_deliveryType_deliveryDate: {
          userId: user.id,
          deliveryType,
          deliveryDate: localDateUtc,
        },
      },
      include: {
        items: { orderBy: { position: "asc" } },
      },
    });

    if (existing) {
      if (existing.transportStatus === TransportStatus.SENT || existing.retryCount >= MAX_RETRIES) {
        return;
      }

      summary.retriedDeliveries += 1;
      await this.dispatchMorningAndRecord(
        user,
        existing.id,
        deliveryType,
        existing.items.length,
        now,
        summary,
      );
      return;
    }

    const limit =
      deliveryType === DeliveryType.DAILY_SWEEP ? user.dailySweepLimit : user.dailyNewLimit;
    const phaseFilter = getPhaseVocabFilter(user.learningPhase);

    let createdId: string | null = null;
    let createdItemCount = 0;

    try {
      const result = await this.prisma.$transaction(async (tx) => {
        const candidates = await tx.vocabulary.findMany({
          where: {
            scopeKey: "GLOBAL",
            isActive: true,
            AND: [phaseFilter],
            userProgress: { none: { userId: user.id } },
          },
          orderBy: [{ frequencyRank: "asc" }, { createdAt: "asc" }],
          take: limit,
          select: { id: true },
        });

        const delivery = await tx.dailyDelivery.create({
          data: {
            userId: user.id,
            deliveryType,
            deliveryDate: localDateUtc,
            transportStatus: TransportStatus.PENDING,
            learningStatus: LearningStatus.NOT_STARTED,
            metadata: {
              phase: user.learningPhase,
              plannedCount: candidates.length,
            },
            items: {
              create: candidates.map((c, idx) => ({
                vocabularyId: c.id,
                position: idx + 1,
              })),
            },
          },
          select: { id: true },
        });

        return { id: delivery.id, itemCount: candidates.length };
      });

      createdId = result.id;
      createdItemCount = result.itemCount;
      summary.createdDeliveries += 1;
    } catch (err) {
      if (isPrismaUniqueError(err)) {
        return;
      }
      throw err;
    }

    if (createdId) {
      await this.dispatchMorningAndRecord(
        user,
        createdId,
        deliveryType,
        createdItemCount,
        now,
        summary,
      );
    }
  }

  /**
   * Evening Kaiwa push (zero AI cost on push — invites user with inline buttons;
   * Gemini is only invoked when the user taps to start).
   */
  private async processUserEveningKaiwa(
    user: User,
    now: Date,
    summary: SchedulerTickSummary,
  ): Promise<void> {
    if (!this.sender.sendDailyEveningKaiwaPrompt) {
      return;
    }

    const { localDateUtc, localHHMM } = getLocalDateParts(now, user.timezone);
    if (!isWithinDeliveryWindow(localHHMM, user.dailyKaiwaTime, "23:30")) {
      return;
    }

    const existing = await this.prisma.dailyDelivery.findUnique({
      where: {
        userId_deliveryType_deliveryDate: {
          userId: user.id,
          deliveryType: DeliveryType.DAILY_KAIWA,
          deliveryDate: localDateUtc,
        },
      },
    });

    if (existing) {
      if (existing.transportStatus === TransportStatus.SENT || existing.retryCount >= MAX_RETRIES) {
        return;
      }
      summary.retriedDeliveries += 1;
      await this.dispatchEveningAndRecord(user, existing.id, summary);
      return;
    }

    let createdId: string | null = null;
    try {
      const created = await this.prisma.dailyDelivery.create({
        data: {
          userId: user.id,
          deliveryType: DeliveryType.DAILY_KAIWA,
          deliveryDate: localDateUtc,
          transportStatus: TransportStatus.PENDING,
          learningStatus: LearningStatus.NOT_STARTED,
          metadata: {
            track: user.preferredKaiwaTrack,
            phase: user.learningPhase,
          },
        },
        select: { id: true },
      });
      createdId = created.id;
      summary.createdDeliveries += 1;
    } catch (err) {
      if (isPrismaUniqueError(err)) {
        return;
      }
      throw err;
    }

    if (createdId) {
      await this.dispatchEveningAndRecord(user, createdId, summary);
    }
  }

  private async dispatchMorningAndRecord(
    user: User,
    deliveryId: string,
    deliveryType: DeliveryType,
    itemCount: number,
    now: Date,
    summary: SchedulerTickSummary,
  ): Promise<void> {
    const dueReviewCount = await this.prisma.userVocabulary.count({
      where: {
        userId: user.id,
        isSuspended: false,
        isMasteredBySweep: false,
        OR: [{ dueAt: { lte: now } }, { fsrsState: "NEW" }],
      },
    });

    if (itemCount === 0 && dueReviewCount === 0) {
      await this.prisma.dailyDelivery.update({
        where: { id: deliveryId },
        data: {
          transportStatus: TransportStatus.SENT,
          learningStatus: LearningStatus.SKIPPED,
          sentAt: now,
        },
      });
      return;
    }

    try {
      const sent = await this.sender.sendDailyMorningPrompt({
        deliveryId,
        telegramId: user.telegramId,
        deliveryType,
        itemCount,
        dueReviewCount,
        phase: user.learningPhase,
      });

      await this.prisma.dailyDelivery.update({
        where: { id: deliveryId },
        data: {
          transportStatus: TransportStatus.SENT,
          telegramChatId: sent.chatId,
          telegramMessageId: sent.messageId,
          sentAt: new Date(),
          lastError: null,
        },
      });
      summary.sentDeliveries += 1;
    } catch (err) {
      const errMessage = err instanceof Error ? err.message : String(err);
      this.logger.error({ err, userId: user.id, deliveryId }, "Failed sending morning delivery");

      await this.prisma.dailyDelivery.update({
        where: { id: deliveryId },
        data: {
          transportStatus: TransportStatus.FAILED,
          retryCount: { increment: 1 },
          lastError: errMessage.slice(0, 500),
        },
      });
      summary.failedDeliveries += 1;
    }
  }

  private async dispatchEveningAndRecord(
    user: User,
    deliveryId: string,
    summary: SchedulerTickSummary,
  ): Promise<void> {
    if (!this.sender.sendDailyEveningKaiwaPrompt) return;

    try {
      const sent = await this.sender.sendDailyEveningKaiwaPrompt({
        deliveryId,
        telegramId: user.telegramId,
        preferredTrack: user.preferredKaiwaTrack,
        phase: user.learningPhase,
      });

      await this.prisma.dailyDelivery.update({
        where: { id: deliveryId },
        data: {
          transportStatus: TransportStatus.SENT,
          telegramChatId: sent.chatId,
          telegramMessageId: sent.messageId,
          sentAt: new Date(),
          lastError: null,
        },
      });
      summary.sentDeliveries += 1;
    } catch (err) {
      const errMessage = err instanceof Error ? err.message : String(err);
      this.logger.error({ err, userId: user.id, deliveryId }, "Failed sending evening Kaiwa prompt");

      await this.prisma.dailyDelivery.update({
        where: { id: deliveryId },
        data: {
          transportStatus: TransportStatus.FAILED,
          retryCount: { increment: 1 },
          lastError: errMessage.slice(0, 500),
        },
      });
      summary.failedDeliveries += 1;
    }
  }
}
