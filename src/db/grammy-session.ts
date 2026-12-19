import type { JlptLevel, Prisma, PrismaClient, QuizType } from "@prisma/client";
import type { StorageAdapter } from "grammy";
import { TtlLruCache } from "../lib/cache.js";
import type { GuidedChoice, KaiwaHintItem, SaveablePhrase } from "../modules/ai/ai.schemas.js";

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

export interface KaiwaUiState {
  sessionId: string;
  jlptLevel: JlptLevel;
  scenarioTitle: string;
  currentTurn: number;
  maxTurns: number;
  lastBotReplyJp: string;
  lastBotReplyVi: string;
  lastBotAudioFileId?: string;
  lastHints: KaiwaHintItem[];
  lastGuidedChoices: GuidedChoice[];
  textHidden: boolean;
  saveablePhrases: SaveablePhrase[];
  savedPhraseIndexes: number[];
}

export interface ShadowingUiState {
  sentenceJp: string;
  sentenceReading: string;
  sentenceVi: string;
  contextVi: string;
  pronunciationTipVi: string;
  audioFileId?: string;
  attempts: number;
}

export interface BotSessionData {
  mode: BotModeState;
  sweep?: SweepSessionState;
  vocab?: VocabSessionState;
  review?: ReviewSessionState;
  kaiwa?: KaiwaUiState;
  shadowing?: ShadowingUiState;
}

export function createInitialSession(): BotSessionData {
  return { mode: "IDLE" };
}

/**
 * Write-through cached PostgreSQL session adapter:
 * - Reads hit bounded RAM cache first (0ms latency) and fall back to Postgres on cold start.
 * - Writes update RAM and persist to Postgres `bot_sessions` so restarts never lose state.
 */
export class PrismaSessionStorage implements StorageAdapter<BotSessionData> {
  private readonly cache = new TtlLruCache<string, BotSessionData>(2_000, 10 * 60_000);

  constructor(private readonly prisma: PrismaClient) {}

  async read(key: string): Promise<BotSessionData | undefined> {
    const cached = this.cache.get(key);
    if (cached) {
      return structuredClone(cached);
    }

    const row = await this.prisma.botSession.findUnique({ where: { key } });
    if (!row) return undefined;

    const data = row.value as unknown as BotSessionData;
    this.cache.set(key, structuredClone(data));
    return data;
  }

  async write(key: string, value: BotSessionData): Promise<void> {
    this.cache.set(key, structuredClone(value));
    const jsonValue = value as unknown as Prisma.InputJsonValue;
    await this.prisma.botSession.upsert({
      where: { key },
      create: { key, value: jsonValue },
      update: { value: jsonValue },
    });
  }

  async delete(key: string): Promise<void> {
    this.cache.delete(key);
    await this.prisma.botSession.deleteMany({ where: { key } });
  }

  invalidate(key: string): void {
    this.cache.delete(key);
  }
}
