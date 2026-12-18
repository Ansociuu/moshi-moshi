import type { Prisma, PrismaClient, QuizType } from "@prisma/client";
import type { StorageAdapter } from "grammy";

export type BotModeState =
  | "IDLE"
  | "ONBOARDING"
  | "IN_SWEEP"
  | "IN_VOCAB"
  | "IN_REVIEW"
  | "IN_KAIWA"
  | "IN_SHADOWING";

export interface SweepSessionState {
  vocabIds: string[];
  currentIndex: number;
  revealed: boolean;
  knownCount: number;
  reviewCount: number;
  deliveryId?: string;
}

export interface VocabSessionState {
  vocabIds: string[];
  currentIndex: number;
  skippedCount: number;
  deliveryId?: string;
}

export interface ReviewSessionItem {
  userVocabularyId: string;
  vocabularyId: string;
  quizType: QuizType;
}

export interface ReviewSessionState {
  items: ReviewSessionItem[];
  currentIndex: number;
  revealed: boolean;
  cardShownAtMs: number;
  completedCount: number;
  againCount: number;
  totalDueAtStart: number;
}

export interface BotSessionData {
  mode: BotModeState;
  sweep?: SweepSessionState;
  vocab?: VocabSessionState;
  review?: ReviewSessionState;
}

export function createInitialSession(): BotSessionData {
  return { mode: "IDLE" };
}

export class PrismaSessionStorage implements StorageAdapter<BotSessionData> {
  constructor(private readonly prisma: PrismaClient) {}

  async read(key: string): Promise<BotSessionData | undefined> {
    const row = await this.prisma.botSession.findUnique({ where: { key } });
    if (!row) return undefined;
    return row.value as unknown as BotSessionData;
  }

  async write(key: string, value: BotSessionData): Promise<void> {
    const jsonValue = value as unknown as Prisma.InputJsonValue;
    await this.prisma.botSession.upsert({
      where: { key },
      create: { key, value: jsonValue },
      update: { value: jsonValue },
    });
  }

  async delete(key: string): Promise<void> {
    await this.prisma.botSession.deleteMany({ where: { key } });
  }
}
