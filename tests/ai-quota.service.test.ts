import type { PrismaClient } from "@prisma/client";
import { describe, expect, it, vi } from "vitest";
import { AiQuotaExceededError, AiQuotaService } from "../src/modules/ai/ai-quota.service.js";

describe("AiQuotaService (TC-19)", () => {
  it("allows calls below dailyAiQuota and throws AiQuotaExceededError at limit", async () => {
    const count = vi.fn().mockResolvedValueOnce(5).mockResolvedValueOnce(30);
    const create = vi.fn().mockResolvedValue({});
    const prisma = { aiUsageLog: { count, create } } as unknown as PrismaClient;

    const svc = new AiQuotaService(prisma);
    const now = new Date("2026-12-19T08:00:00.000Z");

    const ok = await svc.assertWithinQuota("u1", "Asia/Ho_Chi_Minh", 30, now);
    expect(ok).toEqual({ allowed: true, used: 5, limit: 30, remaining: 25 });

    await expect(svc.assertWithinQuota("u1", "Asia/Ho_Chi_Minh", 30, now)).rejects.toBeInstanceOf(
      AiQuotaExceededError,
    );
  });

  it("records usageDate using user's local timezone", async () => {
    const create = vi.fn().mockResolvedValue({});
    const prisma = { aiUsageLog: { create } } as unknown as PrismaClient;
    const svc = new AiQuotaService(prisma);

    // 2026-12-18 19:00 UTC == 2026-12-19 02:00 Asia/Ho_Chi_Minh
    await svc.recordUsage({
      userId: "u1",
      timezone: "Asia/Ho_Chi_Minh",
      feature: "kaiwa_turn",
      usage: {
        provider: "gemini",
        model: "gemini-3.5-flash-lite",
        inputTokens: 400,
        outputTokens: 150,
        audioSeconds: 6,
        estimatedCostUsd: 0.0001,
      },
      now: new Date("2026-12-18T19:00:00.000Z"),
    });

    expect(create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          userId: "u1",
          feature: "kaiwa_turn",
          usageDate: new Date("2026-12-19T00:00:00.000Z"),
          audioSeconds: 6,
        }),
      }),
    );
  });
});
