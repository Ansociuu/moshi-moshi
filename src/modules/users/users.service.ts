import {
  JlptLevel,
  KaiwaTrack,
  LearningPhase,
  VocabDomain,
  type PrismaClient,
  type User,
} from "@prisma/client";
import { TtlLruCache } from "../../lib/cache.js";
import { daysUntil, isValidHHMM, isValidTimezone } from "../../lib/timezone.js";

export interface TelegramUserInput {
  id: number;
  username?: string;
  first_name?: string;
  last_name?: string;
}

export interface LevelProgressSummary {
  label: string;
  total: number;
  masteredBySweep: number;
  inSrs: number;
  dueNow: number;
}

export interface RoadmapStats {
  user: User;
  daysToExam: number | null;
  daysToWork: number | null;
  totalSeen: number;
  totalMasteredBySweep: number;
  totalInSrs: number;
  totalDueNow: number;
  totalReviewsLogged: number;
  levels: LevelProgressSummary[];
}

export const DEFAULT_EXAM_DATE = new Date("2027-07-04T00:00:00.000Z");
export const DEFAULT_WORK_START_DATE = new Date("2028-01-01T00:00:00.000Z");

export class UsersService {
  // Short-lived cache cuts repeated `SELECT users` on rapid inline button clicks
  private readonly userCache = new TtlLruCache<string, User>(1_000, 60_000);

  constructor(
    private readonly prisma: PrismaClient,
    private readonly adminTelegramIds: Set<bigint> = new Set(),
  ) {}

  async findOrCreateByTelegram(tgUser: TelegramUserInput): Promise<{ user: User; isNew: boolean }> {
    const telegramId = BigInt(tgUser.id);
    const cacheKey = telegramId.toString();
    const displayName = [tgUser.first_name, tgUser.last_name].filter(Boolean).join(" ").trim() || null;
    const isAdmin = this.adminTelegramIds.has(telegramId);

    const cached = this.userCache.get(cacheKey);
    if (
      cached &&
      cached.username === (tgUser.username ?? null) &&
      cached.displayName === displayName &&
      (!isAdmin || cached.isAdmin)
    ) {
      return { user: cached, isNew: false };
    }

    const existing = await this.prisma.user.findUnique({ where: { telegramId } });
    if (existing) {
      const needsSync =
        existing.username !== (tgUser.username ?? null) ||
        existing.displayName !== displayName ||
        (isAdmin && !existing.isAdmin);
      if (needsSync) {
        const updated = await this.prisma.user.update({
          where: { id: existing.id },
          data: {
            username: tgUser.username ?? null,
            displayName,
            ...(isAdmin ? { isAdmin: true } : {}),
          },
        });
        this.userCache.set(cacheKey, updated);
        return { user: updated, isNew: false };
      }
      this.userCache.set(cacheKey, existing);
      return { user: existing, isNew: false };
    }

    const created = await this.prisma.user.create({
      data: {
        telegramId,
        username: tgUser.username ?? null,
        displayName,
        currentJlpt: JlptLevel.N5,
        targetJlpt: JlptLevel.N2,
        learningPhase: LearningPhase.SWEEP_N5_N4,
        examDate: DEFAULT_EXAM_DATE,
        workStartDate: DEFAULT_WORK_START_DATE,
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
        isAdmin,
        isActive: true,
      },
    });
    this.userCache.set(cacheKey, created);
    return { user: created, isNew: true };
  }

  async applyMissionPreset(
    userId: string,
    preset: "N3_TO_N2_IT" | "BEGINNER_N5" | "N2_SPRINT",
  ): Promise<User> {
    let updated: User;
    if (preset === "N3_TO_N2_IT") {
      updated = await this.prisma.user.update({
        where: { id: userId },
        data: {
          currentJlpt: JlptLevel.N5,
          targetJlpt: JlptLevel.N2,
          learningPhase: LearningPhase.SWEEP_N5_N4,
          examDate: DEFAULT_EXAM_DATE,
          workStartDate: DEFAULT_WORK_START_DATE,
          profession: "IT_SOFTWARE",
          dailyNewLimit: 10,
          dailySweepLimit: 20,
          dailyReviewCap: 15,
          showRomaji: false,
          preferredKaiwaTrack: KaiwaTrack.IT_ENGINEERING,
        },
      });
    } else if (preset === "N2_SPRINT") {
      updated = await this.prisma.user.update({
        where: { id: userId },
        data: {
          currentJlpt: JlptLevel.N2,
          targetJlpt: JlptLevel.N2,
          learningPhase: LearningPhase.SPRINT_N2,
          examDate: DEFAULT_EXAM_DATE,
          dailyNewLimit: 15,
          dailyReviewCap: 20,
          showRomaji: false,
          preferredKaiwaTrack: KaiwaTrack.IT_ENGINEERING,
        },
      });
    } else {
      updated = await this.prisma.user.update({
        where: { id: userId },
        data: {
          currentJlpt: JlptLevel.N5,
          targetJlpt: JlptLevel.N4,
          learningPhase: LearningPhase.SWEEP_N5_N4,
          dailyNewLimit: 5,
          dailySweepLimit: 10,
          dailyReviewCap: 15,
          showRomaji: true,
          preferredKaiwaTrack: KaiwaTrack.DAILY_LIFE,
        },
      });
    }

    this.userCache.set(updated.telegramId.toString(), updated);
    return updated;
  }

  async updatePreferences(
    userId: string,
    patch: {
      learningPhase?: LearningPhase;
      currentJlpt?: JlptLevel;
      dailyNewLimit?: number;
      dailySweepLimit?: number;
      dailyReviewCap?: number;
      showRomaji?: boolean;
      hideKaiwaTextFirst?: boolean;
      preferredKaiwaTrack?: KaiwaTrack;
      dailyVocabTime?: string;
      dailyKaiwaTime?: string;
      timezone?: string;
      isActive?: boolean;
    },
  ): Promise<User> {
    if (patch.dailyVocabTime && !isValidHHMM(patch.dailyVocabTime)) {
      throw new Error("Invalid dailyVocabTime format (expected HH:mm)");
    }
    if (patch.dailyKaiwaTime && !isValidHHMM(patch.dailyKaiwaTime)) {
      throw new Error("Invalid dailyKaiwaTime format (expected HH:mm)");
    }
    if (patch.timezone && !isValidTimezone(patch.timezone)) {
      throw new Error("Invalid IANA timezone");
    }

    const updated = await this.prisma.user.update({
      where: { id: userId },
      data: patch,
    });
    this.userCache.set(updated.telegramId.toString(), updated);
    return updated;
  }

  /**
   * Privacy deletion (/delete_me): atomically removes user account, cascaded learning history,
   * custom vocabulary, and persisted bot session.
   */
  async deleteUserAccount(userId: string, telegramId: bigint): Promise<void> {
    const sessionKey = `tg:${telegramId.toString()}`;
    await this.prisma.$transaction([
      this.prisma.botSession.deleteMany({ where: { key: sessionKey } }),
      this.prisma.user.deleteMany({ where: { id: userId, telegramId } }),
    ]);
    this.userCache.delete(telegramId.toString());
  }

  async getRoadmapStats(userId: string, now: Date = new Date()): Promise<RoadmapStats> {
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId } });

    const [globalVocab, userProgress, totalReviewsLogged] = await Promise.all([
      this.prisma.vocabulary.findMany({
        where: { scopeKey: "GLOBAL", isActive: true },
        select: { id: true, jlptLevel: true, domain: true },
      }),
      this.prisma.userVocabulary.findMany({
        where: { userId },
        select: {
          vocabularyId: true,
          isMasteredBySweep: true,
          isSuspended: true,
          fsrsState: true,
          dueAt: true,
        },
      }),
      this.prisma.reviewLog.count({ where: { userId } }),
    ]);

    const progressByVocabId = new Map(userProgress.map((p) => [p.vocabularyId, p]));

    const buckets: Array<{
      label: string;
      match: (v: { jlptLevel: JlptLevel; domain: VocabDomain }) => boolean;
    }> = [
      { label: "N5", match: (v) => v.domain === VocabDomain.JLPT_CORE && v.jlptLevel === JlptLevel.N5 },
      { label: "N4", match: (v) => v.domain === VocabDomain.JLPT_CORE && v.jlptLevel === JlptLevel.N4 },
      { label: "N3", match: (v) => v.domain === VocabDomain.JLPT_CORE && v.jlptLevel === JlptLevel.N3 },
      { label: "N2", match: (v) => v.domain === VocabDomain.JLPT_CORE && v.jlptLevel === JlptLevel.N2 },
      {
        label: "IT & Nhật Bản",
        match: (v) => v.domain === VocabDomain.IT_SOFTWARE || v.domain === VocabDomain.JAPAN_LIFE,
      },
    ];

    const levels: LevelProgressSummary[] = buckets.map((bucket) => {
      const items = globalVocab.filter(bucket.match);
      let masteredBySweep = 0;
      let inSrs = 0;
      let dueNow = 0;

      for (const item of items) {
        const uv = progressByVocabId.get(item.id);
        if (!uv || uv.isSuspended) continue;
        if (uv.isMasteredBySweep) {
          masteredBySweep += 1;
        } else {
          inSrs += 1;
          if (!uv.dueAt || uv.dueAt <= now) {
            dueNow += 1;
          }
        }
      }

      return {
        label: bucket.label,
        total: items.length,
        masteredBySweep,
        inSrs,
        dueNow,
      };
    });

    const totalMasteredBySweep = userProgress.filter((u) => u.isMasteredBySweep).length;
    const totalInSrs = userProgress.filter((u) => !u.isMasteredBySweep && !u.isSuspended).length;
    const totalDueNow = userProgress.filter(
      (u) => !u.isMasteredBySweep && !u.isSuspended && (!u.dueAt || u.dueAt <= now),
    ).length;

    return {
      user,
      daysToExam: user.examDate ? daysUntil(user.examDate, now, user.timezone) : null,
      daysToWork: user.workStartDate ? daysUntil(user.workStartDate, now, user.timezone) : null,
      totalSeen: userProgress.length,
      totalMasteredBySweep,
      totalInSrs,
      totalDueNow,
      totalReviewsLogged,
      levels,
    };
  }
}
