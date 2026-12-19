import { GoogleGenAI, type ContentListUnion } from "@google/genai";
import type { z } from "zod";
import type { AppLogger } from "../../lib/logger.js";
import type {
  AiProvider,
  AiResult,
  AiUsageMetrics,
  KaiwaOpeningInput,
  KaiwaRecapInput,
  KaiwaTurnInput,
  ShadowingEvalInput,
  ShadowingPromptInput,
} from "./ai.provider.js";
import {
  KaiwaOpeningOutputSchema,
  KaiwaRecapOutputSchema,
  KaiwaTurnOutputSchema,
  ShadowingEvalOutputSchema,
  ShadowingPromptOutputSchema,
  type KaiwaOpeningOutput,
  type KaiwaRecapOutput,
  type KaiwaTurnOutput,
  type ShadowingEvalOutput,
  type ShadowingPromptOutput,
} from "./ai.schemas.js";

// Conservative token cost estimates (USD per 1M tokens) for Flash-Lite tracking
const INPUT_COST_PER_1M_USD = 0.1;
const OUTPUT_COST_PER_1M_USD = 0.4;

export function stripJsonCodeFences(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.startsWith("```")) {
    return trimmed
      .replace(/^```(?:json)?\s*/i, "")
      .replace(/\s*```$/, "")
      .trim();
  }
  return trimmed;
}

export function estimateGeminiCostUsd(inputTokens: number, outputTokens: number): number {
  return (
    (inputTokens * INPUT_COST_PER_1M_USD) / 1_000_000 +
    (outputTokens * OUTPUT_COST_PER_1M_USD) / 1_000_000
  );
}

export class GeminiAiProvider implements AiProvider {
  private readonly client: GoogleGenAI;

  constructor(
    apiKey: string,
    private readonly model: string,
    private readonly logger: AppLogger,
  ) {
    this.client = new GoogleGenAI({ apiKey });
  }

  private async callStructuredJson<T>(params: {
    systemInstruction: string;
    contents: ContentListUnion;
    schema: z.ZodType<T>;
    temperature?: number;
    audioSeconds?: number;
  }): Promise<AiResult<T>> {
    let lastError: unknown;
    let totalInput = 0;
    let totalOutput = 0;

    for (let attempt = 0; attempt < 2; attempt += 1) {
      const response = await this.client.models.generateContent({
        model: this.model,
        contents: params.contents,
        config: {
          systemInstruction: params.systemInstruction,
          responseMimeType: "application/json",
          temperature: params.temperature ?? 0.45,
        },
      });

      const meta = response.usageMetadata;
      totalInput += meta?.promptTokenCount ?? 0;
      totalOutput += meta?.candidatesTokenCount ?? 0;

      const rawText = response.text ?? "";
      try {
        const cleaned = stripJsonCodeFences(rawText);
        const parsedJson = JSON.parse(cleaned) as unknown;
        const validated = params.schema.parse(parsedJson);

        const usage: AiUsageMetrics = {
          provider: "gemini",
          model: this.model,
          inputTokens: totalInput,
          outputTokens: totalOutput,
          audioSeconds: params.audioSeconds,
          estimatedCostUsd: estimateGeminiCostUsd(totalInput, totalOutput),
        };
        return { data: validated, usage };
      } catch (err) {
        lastError = err;
        this.logger.warn(
          { attempt, err: err instanceof Error ? err.message : String(err) },
          "Gemini structured JSON validation failed; retrying once",
        );
      }
    }

    throw new Error(
      `Gemini failed to return valid structured JSON after retry: ${
        lastError instanceof Error ? lastError.message : String(lastError)
      }`,
    );
  }

  async generateKaiwaOpening(input: KaiwaOpeningInput): Promise<AiResult<KaiwaOpeningOutput>> {
    const targetList =
      input.targetWords.length > 0
        ? input.targetWords.map((w) => `- ${w.word} (${w.reading}): ${w.meaningVi}`).join("\n")
        : "- (Không có từ bắt buộc, dùng từ tự nhiên phù hợp trình độ)";

    const systemInstruction = [
      "Bạn là Moshi Moshi — trợ lý luyện nói tiếng Nhật thực chiến thân thiện cho kỹ sư phần mềm người Việt sắp sang Nhật làm việc.",
      "Nhiệm vụ: Tạo lời mở đầu cho một phiên Micro-Kaiwa ngắn (tối đa 4 lượt thoại).",
      "Luôn trả về ĐÚNG JSON theo cấu trúc yêu cầu, không thêm văn bản bên ngoài JSON.",
      "Giữ câu tiếng Nhật tự nhiên, ngắn gọn (1-2 câu), đúng mức lịch sự của vai diễn.",
    ].join("\n");

    const prompt = [
      `Trình độ người học: JLPT ${input.jlptLevel}`,
      `Kịch bản: [${input.scenarioCode}] ${input.scenarioTitle}`,
      `Mô tả bối cảnh: ${input.scenarioDescription}`,
      `Mức độ lịch sự: ${input.politenessStyle}`,
      `Từ vựng mục tiêu cần khuyến khích người học dùng trong hội thoại:`,
      targetList,
      "",
      "Trả về JSON với ĐÚNG các khóa sau:",
      `{`,
      `  "scenarioCode": "${input.scenarioCode}",`,
      `  "scenarioTitle": "Tiêu đề ngắn tiếng Việt",`,
      `  "scenarioBriefVi": "1-2 câu bối cảnh ngắn gọn bằng tiếng Việt (tối đa 220 ký tự)",`,
      `  "aiRoleDesc": "Mô tả ngắn vai của bạn (VD: Tanaka-san, Tech Lead thân thiện dùng です/ます)",`,
      `  "openingJp": "Câu mở đầu tự nhiên bằng tiếng Nhật (1-2 câu, khuyến khích gợi mở dùng từ mục tiêu)",`,
      `  "openingVi": "Bản dịch tiếng Việt tự nhiên của openingJp",`,
      `  "hints": ["Gợi ý 1 ngắn gọn cho người học (khung câu hoặc từ khóa)", "Gợi ý 2"],`,
      `  "guidedChoices": ["Câu trả lời mẫu 1 (tiếng Nhật tự nhiên)", "Câu trả lời mẫu 2", "Câu trả lời mẫu 3"]`,
      `}`,
    ].join("\n");

    return this.callStructuredJson({
      systemInstruction,
      contents: prompt,
      schema: KaiwaOpeningOutputSchema,
      temperature: 0.5,
    });
  }

  async evaluateKaiwaTurn(input: KaiwaTurnInput): Promise<AiResult<KaiwaTurnOutput>> {
    const targetList =
      input.targetWords.length > 0
        ? input.targetWords.map((w) => `- ${w.word} (${w.reading}): ${w.meaningVi}`).join("\n")
        : "- (Không có)";

    const historyText = input.history
      .slice(-6)
      .map((t) => `${t.role === "BOT" ? "AI" : "User"}: ${t.contentJp}`)
      .join("\n");

    const isFinalTurn = input.currentTurn >= input.maxTurns;

    const systemInstruction = [
      "Bạn là Moshi Moshi — trợ lý luyện nói tiếng Nhật thực chiến thân thiện, khích lệ, không phán xét.",
      "Nếu đầu vào là âm thanh (voice), hãy chép lại CHÍNH XÁC câu tiếng Nhật người học nói vào transcriptJp (giữ nguyên lỗi thực tế để góp ý chính xác, không tự sửa đẹp trong transcript).",
      "Góp ý (feedbackVi) phải cực ngắn gọn bằng tiếng Việt (tối đa 2 câu): 1 điểm làm tốt + 1 điểm sửa quan trọng nhất (trợ từ, chia động từ, độ lịch sự công sở Nhật).",
      "Luôn trả về ĐÚNG JSON theo schema.",
    ].join("\n");

    const promptText = [
      `Tình huống: ${input.scenarioTitle} (${input.scenarioBriefVi})`,
      `Vai của bạn: ${input.aiRoleDesc} | Trình độ người học: JLPT ${input.jlptLevel}`,
      `Lượt hiện tại: ${input.currentTurn}/${input.maxTurns}${isFinalTurn ? " (ĐÂY LÀ LƯỢT CUỐI — hãy đặt shouldEnd: true và đưa câu kết thúc hội thoại tự nhiên!)" : ""}`,
      `Từ mục tiêu:`,
      targetList,
      `Lịch sử hội thoại gần nhất:`,
      historyText,
      input.userInput.type === "TEXT"
        ? `Câu trả lời mới nhất của người học (TEXT): ${input.userInput.text}`
        : `Câu trả lời mới nhất của người học nằm trong file âm thanh đính kèm (VOICE). Hãy nghe, chép lại chính xác vào transcriptJp và đánh giá.`,
      "",
      "Trả về JSON với ĐÚNG các khóa:",
      `{`,
      `  "transcriptJp": "Câu tiếng Nhật người học đã nói/nhập",`,
      `  "usedTargetWords": ["Mảng các từ trong danh sách Từ mục tiêu mà người học vừa dùng đúng (dạng chữ gốc như trong danh sách)"],`,
      `  "isUnderstandable": true,`,
      `  "feedbackVi": "Nhận xét ngắn gọn tiếng Việt tối đa 2 câu (<= 260 ký tự), thân thiện",`,
      `  "naturalSuggestionJp": "1 câu tiếng Nhật tự nhiên hơn theo văn phong người Nhật thật (hoặc null nếu câu người học đã rất tự nhiên)",`,
      `  "shouldEnd": ${isFinalTurn ? "true" : "false"},`,
      `  "botReplyJp": "Câu đáp tiếp theo của vai AI bằng tiếng Nhật (1-2 câu tự nhiên)",`,
      `  "botReplyVi": "Dịch nghĩa tiếng Việt ngắn gọn của botReplyJp",`,
      `  "hints": ["Gợi ý 1 cho lượt tiếp theo (mảng rỗng nếu shouldEnd=true)", "Gợi ý 2"],`,
      `  "guidedChoices": ["Lựa chọn 1 tiếng Nhật (mảng rỗng nếu shouldEnd=true)", "Lựa chọn 2", "Lựa chọn 3"]`,
      `}`,
    ].join("\n");

    const contents: ContentListUnion =
      input.userInput.type === "VOICE"
        ? [
            { text: promptText },
            {
              inlineData: {
                mimeType: input.userInput.voice.mimeType,
                data: input.userInput.voice.base64Audio,
              },
            },
          ]
        : promptText;

    return this.callStructuredJson({
      systemInstruction,
      contents,
      schema: KaiwaTurnOutputSchema,
      temperature: 0.4,
      audioSeconds:
        input.userInput.type === "VOICE" ? input.userInput.voice.durationSeconds : undefined,
    });
  }

  async generateKaiwaRecap(input: KaiwaRecapInput): Promise<AiResult<KaiwaRecapOutput>> {
    const historyText = input.history
      .map((t) => `${t.role === "BOT" ? "AI" : "User"}: ${t.contentJp}`)
      .join("\n");

    const targetList = input.targetWords.map((w) => `${w.word} (${w.reading})`).join(", ");

    const systemInstruction = [
      "Bạn là Moshi Moshi — trợ lý học tiếng Nhật thân thiện, ngắn gọn.",
      "Nhiệm vụ: Tạo Recap Card tổng kết phiên Kaiwa vừa xong + rút ra 1-2 cụm từ thực dụng nhất để người học lưu vào sổ ôn SRS.",
      "reading PHẢI chỉ gồm Hiragana/Katakana (không Kanji, không Romaji). hanViet viết HOA tiếng Việt (hoặc null nếu là Katakana/thuần Nhật).",
      "Luôn trả về ĐÚNG JSON.",
    ].join("\n");

    const prompt = [
      `Tình huống: ${input.scenarioTitle} | JLPT ${input.jlptLevel}`,
      `Từ mục tiêu ban đầu: ${targetList || "(không có)"}`,
      `Toàn bộ hội thoại:`,
      historyText,
      "",
      "Trả về JSON với ĐÚNG các khóa:",
      `{`,
      `  "summaryVi": "Tóm tắt 1 câu khích lệ ngắn gọn bằng tiếng Việt",`,
      `  "strengthVi": "1 điểm người học làm tốt nhất trong buổi vừa rồi",`,
      `  "keyTakeawayVi": "1 mẹo nói tự nhiên kiểu Nhật đắt giá nhất rút ra từ buổi này",`,
      `  "saveablePhrases": [`,
      `    {`,
      `      "word": "Từ/cụm tiếng Nhật đáng học (VD: 確認中)",`,
      `      "reading": "かくにんちゅう",`,
      `      "hanViet": "XÁC NHẬN TRUNG",`,
      `      "meaningVi": "Nghĩa tiếng Việt ngắn gọn",`,
      `      "exampleJp": "1 câu ví dụ công sở/đời sống ngắn bằng tiếng Nhật",`,
      `      "exampleVi": "Dịch nghĩa tiếng Việt"`,
      `    }`,
      `  ]`,
      `}`,
    ].join("\n");

    return this.callStructuredJson({
      systemInstruction,
      contents: prompt,
      schema: KaiwaRecapOutputSchema,
      temperature: 0.35,
    });
  }

  async generateShadowingPrompt(
    input: ShadowingPromptInput,
  ): Promise<AiResult<ShadowingPromptOutput>> {
    const systemInstruction = [
      "Bạn là Moshi Moshi — trợ lý luyện phát âm Shadowing tiếng Nhật cho kỹ sư phần mềm sắp sang Nhật.",
      "Tạo ĐÚNG 1 câu tiếng Nhật thực dụng ngắn (12-30 ký tự), tự nhiên trong công việc IT hoặc đời sống tại Nhật để luyện nói nhại 1 phút.",
      "sentenceReading chỉ dùng Hiragana/Katakana. Luôn trả về ĐÚNG JSON.",
    ].join("\n");

    const wordHint = input.targetWord
      ? `Hãy lồng ghép tự nhiên từ này vào câu: ${input.targetWord.word} (${input.targetWord.reading} - ${input.targetWord.meaningVi}).`
      : "Chọn 1 câu giao tiếp thực tế hữu ích trong công ty IT hoặc đời sống Nhật Bản.";

    const prompt = [
      `Trình độ: JLPT ${input.jlptLevel} | Chủ đề: ${input.track}`,
      wordHint,
      "",
      "Trả về JSON:",
      `{`,
      `  "sentenceJp": "Câu tiếng Nhật mẫu ngắn gọn tự nhiên",`,
      `  "sentenceReading": "Cách đọc hoàn toàn bằng Hiragana/Katakana",`,
      `  "sentenceVi": "Nghĩa tiếng Việt tự nhiên",`,
      `  "contextVi": "1 câu ngắn mô tả khi nào dùng câu này ở Nhật",`,
      `  "pronunciationTipVi": "1 mẹo phát âm cụ thể (trường âm, âm ngắt っ, nối âm hoặc ngữ điệu)"`,
      `}`,
    ].join("\n");

    return this.callStructuredJson({
      systemInstruction,
      contents: prompt,
      schema: ShadowingPromptOutputSchema,
      temperature: 0.6,
    });
  }

  async evaluateShadowing(input: ShadowingEvalInput): Promise<AiResult<ShadowingEvalOutput>> {
    const systemInstruction = [
      "Bạn là Moshi Moshi — giáo viên luyện phát âm tiếng Nhật thân thiện và tinh tế.",
      "Hãy nghe kỹ file âm thanh người học đọc nhại lại câu mẫu tiếng Nhật.",
      "Nhận xét chân thực, nhẹ nhàng về trường âm, âm ngắt (っ), trợ từ, tốc độ và độ rõ ràng.",
      "Luôn trả về ĐÚNG JSON.",
    ].join("\n");

    const promptText = [
      `Câu mẫu tiếng Nhật: ${input.referenceJp}`,
      `Cách đọc chuẩn: ${input.referenceReading}`,
      "Nghe file âm thanh đính kèm và trả về JSON:",
      `{`,
      `  "heardJp": "Những gì bạn nghe thấy người học đọc (bằng tiếng Nhật)",`,
      `  "scoreLabel": "EXCELLENT hoặc GOOD hoặc KEEP_TRYING",`,
      `  "praiseVi": "1 câu khen điểm làm tốt (tốc độ, độ rõ, ngữ điệu...)",`,
      `  "fixTipVi": "1 góp ý cụ thể nhất để đọc giống người bản xứ hơn (hoặc khen tiếp nếu đã rất chuẩn)",`,
      `  "retryRecommended": true hoặc false`,
      `}`,
    ].join("\n");

    return this.callStructuredJson({
      systemInstruction,
      contents: [
        { text: promptText },
        {
          inlineData: {
            mimeType: input.voice.mimeType,
            data: input.voice.base64Audio,
          },
        },
      ],
      schema: ShadowingEvalOutputSchema,
      temperature: 0.3,
      audioSeconds: input.voice.durationSeconds,
    });
  }
}
