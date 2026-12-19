import { KaiwaTrack } from "@prisma/client";
import { describe, expect, it } from "vitest";
import {
  KaiwaOpeningOutputSchema,
  KaiwaRecapOutputSchema,
  KaiwaTurnOutputSchema,
  ShadowingEvalOutputSchema,
} from "../src/modules/ai/ai.schemas.js";
import { stripJsonCodeFences } from "../src/modules/ai/gemini.provider.js";
import { KAIWA_SCENARIOS, pickScenarioForTrack } from "../src/modules/ai/scenarios.js";

describe("AI Zod Schemas & IT Japan Scenario Catalog", () => {
  it("strips markdown json fences cleanly", () => {
    expect(stripJsonCodeFences("```json\n{\"ok\":true}\n```")).toBe("{\"ok\":true}");
    expect(stripJsonCodeFences("  {\"ok\":true}  ")).toBe("{\"ok\":true}");
  });

  it("validates structured Kaiwa opening, turn, recap, and shadowing schemas", () => {
    const opening = KaiwaOpeningOutputSchema.parse({
      scenarioCode: "it_standup_progress",
      scenarioTitle: "Báo cáo họp sáng",
      scenarioBriefVi: "Tanaka-san hỏi tiến độ API hôm nay.",
      aiRoleDesc: "Tanaka-san, Tech Lead",
      openingJp: "おはようございます！昨日のAPIの進捗はどうですか？",
      openingVi: "Chào buổi sáng! Tiến độ API hôm qua sao rồi?",
      hints: ["～は終わりました。", "今確認中です。"],
      guidedChoices: ["順調です。", "確認中です。", "少し遅れています。"],
    });
    expect(opening.hints).toHaveLength(2);

    const turn = KaiwaTurnOutputSchema.parse({
      transcriptJp: "今確認中です。",
      usedTargetWords: ["確認"],
      isUnderstandable: true,
      feedbackVi: "Rất tự nhiên!",
      naturalSuggestionJp: null,
      shouldEnd: false,
      botReplyJp: "了解です！",
      botReplyVi: "Rõ rồi!",
      hints: ["ありがとうございます。"],
      guidedChoices: ["よろしくお願いします。", "はい。"],
    });
    expect(turn.usedTargetWords).toEqual(["確認"]);

    const recap = KaiwaRecapOutputSchema.parse({
      summaryVi: "Tốt lắm!",
      strengthVi: "Dùng です/ます tự nhiên.",
      keyTakeawayVi: "Dùng ～中です rất gọn.",
      saveablePhrases: [
        {
          word: "確認中",
          reading: "かくにんちゅう",
          hanViet: "XÁC NHẬN TRUNG",
          meaningVi: "đang kiểm tra",
          exampleJp: "今確認中です。",
          exampleVi: "Tôi đang kiểm tra.",
        },
      ],
    });
    expect(recap.saveablePhrases[0]?.word).toBe("確認中");

    const shadow = ShadowingEvalOutputSchema.parse({
      heardJp: "ただいま確認中です。",
      scoreLabel: "GOOD",
      praiseVi: "Rất rõ ràng!",
      fixTipVi: "Kéo dài trường âm ちゅう thêm chút nhé.",
      retryRecommended: false,
    });
    expect(shadow.scoreLabel).toBe("GOOD");
  });

  it("picks unseen scenarios first and contains all 21 curated IT/Office/Life scenarios", () => {
    expect(KAIWA_SCENARIOS.length).toBe(21);

    const officeScenarios = KAIWA_SCENARIOS.filter((s) => s.track === KaiwaTrack.OFFICE_KEIGO);
    const seen = officeScenarios.slice(0, 4).map((s) => s.code);
    const picked = pickScenarioForTrack(KaiwaTrack.OFFICE_KEIGO, seen, () => 0);

    expect(picked.code).toBe(officeScenarios[4]?.code);
  });
});
