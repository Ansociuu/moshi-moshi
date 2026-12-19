import type { PrismaClient } from "@prisma/client";
import { getLocalDateParts } from "../../lib/timezone.js";
import type { AiUsageMetrics } from "./ai.provider.js";

export interface QuotaStatus {
  allowed: boolean;
  used: number;
  limit: number;
  remaining: number;
}

export class AiQuotaExceededError extends Error {
  constructor(
    public readonly used: number,
    public readonly limit: number,
  ) {
    super(`Daily AI quota exceeded (${used}/${limit})`);
    this.name = "AiQuotaExceededError";
  }
}

export class AiQuotaService {
  constructor(private readonly prisma: PrismaClient) {}

  async checkQuota(
    userId: string,
    timezone: string,
    dailyAiQuota: number,
    now: Date = new Date(),
  ): Promise<QuotaStatus> {
    const { localDateUtc } = getLocalDateParts(now, timezone);

    const used = await this.prisma.aiUsageLog.count({
      where: {
        userId,
        usageDate: localDateUtc,
      },
    });

    const remaining = Math.max(0, dailyAiQuota - used);
    return {
      allowed: used < dailyAiQuota,
      used,
      limit: dailyAiQuota,
      remaining,
    };
  }

  async assertWithinQuota(
    userId: string,
    timezone: string,
    dailyAiQuota: number,
    now: Date = new Date(),
  ): Promise<QuotaStatus> {
    const status = await this.checkQuota(userId, timezone, dailyAiQuota, now);
    if (!status.allowed) {
      throw new AiQuotaExceededError(status.used, status.limit);
    }
    return status;
  }

  async recordUsage(params: {
    userId: string;
    timezone: string;
    feature: "kaiwa_init" | "kaiwa_turn" | "kaiwa_recap" | "shadowing_init" | "shadowing_eval";
    usage: AiUsageMetrics;
    now?: Date;
  }): Promise<void> {
    const { localDateUtc } = getLocalDateParts(params.now ?? new Date(), params.timezone);

    await this.prisma.aiUsageLog.create({
      data: {
        userId: params.userId,
        feature: params.feature,
        provider: params.usage.provider,
        model: params.usage.model,
        inputTokens: params.usage.inputTokens,
        outputTokens: params.usage.outputTokens,
        audioSeconds: params.usage.audioSeconds ?? null,
        estimatedCostUsd: params.usage.estimatedCostUsd,
        usageDate: localDateUtc,
      },
    });
  }
}
