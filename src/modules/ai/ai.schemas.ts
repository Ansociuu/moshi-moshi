import { z } from "zod";

export const KaiwaHintItemSchema = z.object({
  patternJp: z.string().min(1).max(180),
  grammarVi: z.string().min(1).max(260),
  sampleJp: z.string().min(1).max(200),
  sampleReading: z.string().min(1).max(280),
  sampleVi: z.string().min(1).max(220),
});

export const GuidedChoiceSchema = z.object({
  jp: z.string().min(1).max(200),
  reading: z.string().min(1).max(280),
  vi: z.string().min(1).max(220),
  nuanceVi: z.string().min(1).max(120),
});

export const KaiwaOpeningOutputSchema = z.object({
  scenarioCode: z.string().min(1).max(80),
  scenarioTitle: z.string().min(1).max(120),
  scenarioBriefVi: z.string().min(1).max(260),
  aiRoleDesc: z.string().min(1).max(180),
  openingJp: z.string().min(1).max(300),
  openingVi: z.string().min(1).max(300),
  hints: z.array(KaiwaHintItemSchema).min(1).max(3),
  guidedChoices: z.array(GuidedChoiceSchema).min(2).max(4),
});

export const KaiwaTurnOutputSchema = z.object({
  transcriptJp: z.string().min(1).max(400),
  transcriptVi: z.string().min(1).max(320),
  usedTargetWords: z.array(z.string()).default([]),
  isUnderstandable: z.boolean().default(true),
  feedbackVi: z.string().min(1).max(340),
  naturalSuggestionJp: z.string().max(300).nullable().optional(),
  naturalSuggestionVi: z.string().max(260).nullable().optional(),
  shouldEnd: z.boolean().default(false),
  botReplyJp: z.string().min(1).max(300),
  botReplyVi: z.string().min(1).max(300),
  hints: z.array(KaiwaHintItemSchema).max(3).default([]),
  guidedChoices: z.array(GuidedChoiceSchema).max(4).default([]),
});

export const SaveablePhraseSchema = z.object({
  word: z.string().min(1).max(80),
  reading: z.string().min(1).max(120),
  hanViet: z.string().max(120).nullable().optional(),
  meaningVi: z.string().min(1).max(180),
  exampleJp: z.string().min(1).max(260),
  exampleVi: z.string().min(1).max(260),
});

export const KaiwaRecapOutputSchema = z.object({
  summaryVi: z.string().min(1).max(280),
  strengthVi: z.string().min(1).max(240),
  keyTakeawayVi: z.string().min(1).max(300),
  saveablePhrases: z.array(SaveablePhraseSchema).min(1).max(3),
});

export const ShadowingPromptOutputSchema = z.object({
  sentenceJp: z.string().min(1).max(220),
  sentenceReading: z.string().min(1).max(300),
  sentenceVi: z.string().min(1).max(240),
  contextVi: z.string().min(1).max(200),
  pronunciationTipVi: z.string().min(1).max(220),
});

export const ShadowingEvalOutputSchema = z.object({
  heardJp: z.string().min(1).max(300),
  scoreLabel: z.enum(["EXCELLENT", "GOOD", "KEEP_TRYING"]),
  praiseVi: z.string().min(1).max(220),
  fixTipVi: z.string().min(1).max(260),
  retryRecommended: z.boolean(),
});

export type KaiwaHintItem = z.infer<typeof KaiwaHintItemSchema>;
export type GuidedChoice = z.infer<typeof GuidedChoiceSchema>;
export type KaiwaOpeningOutput = z.infer<typeof KaiwaOpeningOutputSchema>;
export type KaiwaTurnOutput = z.infer<typeof KaiwaTurnOutputSchema>;
export type SaveablePhrase = z.infer<typeof SaveablePhraseSchema>;
export type KaiwaRecapOutput = z.infer<typeof KaiwaRecapOutputSchema>;
export type ShadowingPromptOutput = z.infer<typeof ShadowingPromptOutputSchema>;
export type ShadowingEvalOutput = z.infer<typeof ShadowingEvalOutputSchema>;
