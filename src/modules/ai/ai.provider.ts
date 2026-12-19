import type { JlptLevel, KaiwaTrack } from "@prisma/client";
import type {
  KaiwaOpeningOutput,
  KaiwaRecapOutput,
  KaiwaTurnOutput,
  ShadowingEvalOutput,
  ShadowingPromptOutput,
} from "./ai.schemas.js";

export interface TargetVocabPromptItem {
  id: string;
  word: string;
  reading: string;
  meaningVi: string;
}

export interface VoiceAudioInput {
  mimeType: string;
  base64Audio: string;
  durationSeconds?: number;
}

export interface KaiwaOpeningInput {
  jlptLevel: JlptLevel;
  track: KaiwaTrack;
  scenarioCode: string;
  scenarioTitle: string;
  scenarioDescription: string;
  politenessStyle: string;
  targetWords: TargetVocabPromptItem[];
  maxTurns: number;
}

export interface KaiwaHistoryTurn {
  role: "BOT" | "USER";
  contentJp: string;
}

export interface KaiwaTurnInput {
  jlptLevel: JlptLevel;
  track: KaiwaTrack;
  scenarioTitle: string;
  scenarioBriefVi: string;
  aiRoleDesc: string;
  targetWords: TargetVocabPromptItem[];
  history: KaiwaHistoryTurn[];
  currentTurn: number;
  maxTurns: number;
  userInput:
    | { type: "TEXT"; text: string }
    | { type: "VOICE"; voice: VoiceAudioInput };
}

export interface KaiwaRecapInput {
  jlptLevel: JlptLevel;
  track: KaiwaTrack;
  scenarioTitle: string;
  targetWords: TargetVocabPromptItem[];
  history: KaiwaHistoryTurn[];
}

export interface ShadowingPromptInput {
  jlptLevel: JlptLevel;
  track: KaiwaTrack;
  targetWord?: TargetVocabPromptItem;
}

export interface ShadowingEvalInput {
  referenceJp: string;
  referenceReading: string;
  voice: VoiceAudioInput;
}

export interface AiUsageMetrics {
  provider: string;
  model: string;
  inputTokens: number;
  outputTokens: number;
  audioSeconds?: number;
  estimatedCostUsd: number;
}

export interface AiResult<T> {
  data: T;
  usage: AiUsageMetrics;
}

export interface AiProvider {
  generateKaiwaOpening(input: KaiwaOpeningInput): Promise<AiResult<KaiwaOpeningOutput>>;
  evaluateKaiwaTurn(input: KaiwaTurnInput): Promise<AiResult<KaiwaTurnOutput>>;
  generateKaiwaRecap(input: KaiwaRecapInput): Promise<AiResult<KaiwaRecapOutput>>;
  generateShadowingPrompt(input: ShadowingPromptInput): Promise<AiResult<ShadowingPromptOutput>>;
  evaluateShadowing(input: ShadowingEvalInput): Promise<AiResult<ShadowingEvalOutput>>;
}
