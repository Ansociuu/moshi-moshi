import {
  DeliveryType,
  JlptLevel,
  KaiwaTrack,
  LearningPhase,
  LearningStatus,
  TransportStatus,
  type PrismaClient,
  type User,
} from "@prisma/client";
import { describe, expect, it, vi } from "vitest";
import { createLogger } from "../src/lib/logger.js";
import {
  SchedulerService,
  type DailyMessageSender,
} from "../src/modules/scheduler/scheduler.service.js";

function makeUser(overrides: Partial<User> = {}): User {
  return {
    id: "user-1",
    telegramId: BigInt(123456),
    username: "ansociuu",
    displayName: "An",
    currentJlpt: JlptLevel.N5,
    targetJlpt: JlptLevel.N2,
    learningPhase: LearningPhase.SWEEP_N5_N4,
    examDate: new Date("2027-07-04T00:00:00.000Z"),
    workStartDate: new Date("2028-01-01T00:00:00.000Z"),
    profession: "IT_SOFTWARE",
    timezone: "Asia/Ho_Chi_Minh",
    dailyVocabTime: "08:00",
    dailyKaiwaTime: "20:00",
    dailyNewLimit: 10,
    dailySweepLimit: 20,
    dailyReviewCap: 15,
    showRomaji: false,
    hideKaiwaTextFirst: false,
    preferredKaiwaTrack: KaiwaTrack.IT_ENGINEERING,
    dailyAiQuota: 30,
    isAdmin: false,
    isActive: true,
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides,
  };
}

describe("SchedulerService (TC-09, TC-10, TC-11, TC-12)", () => {
  const logger = createLogger("silent");

  it("creates and sends a delivery inside catch-up window and skips when already SENT (TC-09, TC-10)", async () => {
    const user = makeUser();
    const deliveryUpdate = vi.fn().mockResolvedValue({});
    const findUnique = vi
      .fn()
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({
        id: "del-1",
        transportStatus: TransportStatus.SENT,
        retryCount: 0,
        items: [{ vocabularyId: "v1" }],
      });

    const prisma = {
      user: { findMany: vi.fn().mockResolvedValue([user]) },
      dailyDelivery: { findUnique, update: deliveryUpdate },
      userVocabulary: { count: vi.fn().mockResolvedValue(2) },
      $transaction: vi.fn(async (cb: (tx: unknown) => Promise<unknown>) =>
        cb({
          vocabulary: { findMany: vi.fn().mockResolvedValue([{ id: "v1" }, { id: "v2" }]) },
          dailyDelivery: { create: vi.fn().mockResolvedValue({ id: "del-1" }) },
        }),
      ),
    } as unknown as PrismaClient;

    const sender: DailyMessageSender = {
      sendDailyMorningPrompt: vi.fn().mockResolvedValue({ chatId: BigInt(123456), messageId: 99 }),
    };

    const scheduler = new SchedulerService(prisma, sender, logger);
    // 09:30 Asia/Ho_Chi_Minh (02:30 UTC) — inside 08:00..22:00 catch-up window
    const now = new Date("2026-12-19T02:30:00.000Z");

    const first = await scheduler.runTick(now);
    expect(first.createdDeliveries).toBe(1);
    expect(first.sentDeliveries).toBe(1);
    expect(sender.sendDailyMorningPrompt).toHaveBeenCalledTimes(1);

    // Second run same day must be idempotent no-op
    const second = await scheduler.runTick(now);
    expect(second.createdDeliveries).toBe(0);
    expect(second.sentDeliveries).toBe(0);
    expect(sender.sendDailyMorningPrompt).toHaveBeenCalledTimes(1);
  });

  it("retries FAILED delivery using existing items without creating a new batch (TC-11)", async () => {
    const user = makeUser();
    const deliveryUpdate = vi.fn().mockResolvedValue({});
    const txSpy = vi.fn();

    const prisma = {
      user: { findMany: vi.fn().mockResolvedValue([user]) },
      dailyDelivery: {
        findUnique: vi.fn().mockResolvedValue({
          id: "del-retry",
          deliveryType: DeliveryType.DAILY_SWEEP,
          transportStatus: TransportStatus.FAILED,
          learningStatus: LearningStatus.NOT_STARTED,
          retryCount: 1,
          items: [{ vocabularyId: "v1" }, { vocabularyId: "v2" }, { vocabularyId: "v3" }],
        }),
        update: deliveryUpdate,
      },
      userVocabulary: { count: vi.fn().mockResolvedValue(0) },
      $transaction: txSpy,
    } as unknown as PrismaClient;

    const sender: DailyMessageSender = {
      sendDailyMorningPrompt: vi.fn().mockResolvedValue({ chatId: BigInt(123456), messageId: 105 }),
    };

    const scheduler = new SchedulerService(prisma, sender, logger);
    const result = await scheduler.runTick(new Date("2026-12-19T03:00:00.000Z"));

    expect(txSpy).not.toHaveBeenCalled();
    expect(result.retriedDeliveries).toBe(1);
    expect(result.sentDeliveries).toBe(1);
    expect(sender.sendDailyMorningPrompt).toHaveBeenCalledWith(
      expect.objectContaining({
        deliveryId: "del-retry",
        itemCount: 3,
      }),
    );
  });

  it("skips outside delivery window (before 08:00 or after 22:00)", async () => {
    const user = makeUser();
    const findUnique = vi.fn();
    const prisma = {
      user: { findMany: vi.fn().mockResolvedValue([user]) },
      dailyDelivery: { findUnique },
    } as unknown as PrismaClient;

    const sender: DailyMessageSender = {
      sendDailyMorningPrompt: vi.fn(),
    };

    const scheduler = new SchedulerService(prisma, sender, logger);
    // 23:15 Asia/Ho_Chi_Minh (16:15 UTC) — after 22:00 cutoff
    const result = await scheduler.runTick(new Date("2026-12-19T16:15:00.000Z"));

    expect(result.createdDeliveries).toBe(0);
    expect(findUnique).not.toHaveBeenCalled();
  });

  it("dispatches evening DAILY_KAIWA prompt inside 20:00..23:30 window idempotently", async () => {
    const user = makeUser();
    const deliveryUpdate = vi.fn().mockResolvedValue({});
    const deliveryCreate = vi.fn().mockResolvedValue({ id: "kaiwa-del-1" });
    const findUnique = vi.fn().mockImplementation(async ({ where }: { where: { userId_deliveryType_deliveryDate: { deliveryType: DeliveryType } } }) => {
      if (where.userId_deliveryType_deliveryDate.deliveryType === DeliveryType.DAILY_SWEEP) {
        // Morning already sent
        return { id: "morning-1", transportStatus: TransportStatus.SENT, retryCount: 0, items: [] };
      }
      return null;
    });

    const prisma = {
      user: { findMany: vi.fn().mockResolvedValue([user]) },
      dailyDelivery: { findUnique, create: deliveryCreate, update: deliveryUpdate },
    } as unknown as PrismaClient;

    const sender: DailyMessageSender = {
      sendDailyMorningPrompt: vi.fn(),
      sendDailyEveningKaiwaPrompt: vi
        .fn()
        .mockResolvedValue({ chatId: BigInt(123456), messageId: 202 }),
    };

    const scheduler = new SchedulerService(prisma, sender, logger);
    // 20:30 Asia/Ho_Chi_Minh (13:30 UTC)
    const result = await scheduler.runTick(new Date("2026-12-19T13:30:00.000Z"));

    expect(result.createdDeliveries).toBe(1);
    expect(result.sentDeliveries).toBe(1);
    expect(sender.sendDailyMorningPrompt).not.toHaveBeenCalled();
    expect(sender.sendDailyEveningKaiwaPrompt).toHaveBeenCalledWith(
      expect.objectContaining({
        deliveryId: "kaiwa-del-1",
        preferredTrack: KaiwaTrack.IT_ENGINEERING,
      }),
    );
  });
});
