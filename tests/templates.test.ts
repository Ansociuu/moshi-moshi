import { JlptLevel, VocabDomain } from "@prisma/client";
import { describe, expect, it } from "vitest";
import {
  renderKaiwaGuidedChoicesMessage,
  renderKaiwaHintsMessage,
  renderKaiwaTurnCard,
  renderVocabCard,
} from "../src/bot/templates.js";
import { escapeHtml } from "../src/lib/html.js";
import type { VocabCardDetail } from "../src/modules/vocab/vocab.service.js";

function makeSampleDetail(): VocabCardDetail {
  return {
    vocab: {
      id: "00000000-0000-0000-0000-000000000001",
      scopeKey: "GLOBAL",
      word: "確認",
      reading: "かくにん",
      romaji: "kakunin",
      hanViet: "XÁC NHẬN",
      meaningVi: "xác nhận, kiểm tra lại",
      wordType: "Danh từ / する",
      jlptLevel: JlptLevel.N3,
      domain: VocabDomain.JLPT_CORE,
      tags: ["office"],
      registerNote: null,
      exampleJp: "本番環境へ反映する前に、設定を確認してください。",
      exampleReading: null,
      exampleVi: "Trước khi áp dụng lên production, hãy kiểm tra lại cấu hình.",
      nuanceNote: "Cẩn thận <script> & ký tự > đặc biệt.",
      audioFileId: null,
      exampleAudioFileId: null,
      frequencyRank: 601,
      source: "test",
      ownerUserId: null,
      isActive: true,
      createdAt: new Date(),
      updatedAt: new Date(),
    },
    kanjiItems: [
      { character: "確", hanViet: "XÁC", meaningVi: "chắc chắn", radicals: null, mnemonicVi: null },
      { character: "認", hanViet: "NHẬN", meaningVi: "nhận biết", radicals: null, mnemonicVi: null },
    ],
    wordFamily: [
      { word: "確実", reading: "かくじつ", hanViet: "XÁC THỰC", meaningVi: "chắc chắn" },
    ],
  };
}

describe("HTML Templates & Kanji Han Viet Rendering (TC-04)", () => {
  it("escapes HTML special chars safely", () => {
    expect(escapeHtml("a < b & c > d")).toBe("a &lt; b &amp; c &gt; d");
  });

  it("renders Kanji Han Viet breakdown + Word Family and hides Romaji by default", () => {
    const html = renderVocabCard({
      detail: makeSampleDetail(),
      index: 0,
      total: 10,
      showRomaji: false,
    });

    expect(html).toContain("確認");
    expect(html).toContain("かくにん");
    expect(html).toContain("XÁC NHẬN");
    expect(html).toContain("<code>確</code> (XÁC)");
    expect(html).toContain("<code>認</code> (NHẬN)");
    expect(html).toContain("確実 (XÁC THỰC)");
    expect(html).toContain("&lt;script&gt; &amp; ký tự &gt;");
    expect(html).not.toContain("kakunin");
  });

  it("shows Romaji when user explicitly enables showRomaji", () => {
    const html = renderVocabCard({
      detail: makeSampleDetail(),
      index: 0,
      total: 10,
      showRomaji: true,
    });

    expect(html).toContain("kakunin");
  });

  it("renders detailed Kaiwa grammar hints, translated guided choices, and turn transcriptVi safely", () => {
    const hintsHtml = renderKaiwaHintsMessage([
      {
        patternJp: "<A>は終わりましたが、今<B>を確認中です。",
        grammarVi: "Dùng ～は終わりました + が để nối ý đối lập nhẹ.",
        sampleJp: "実装は終わりましたが、今テストを確認中です。",
        sampleReading: "じっそうはおわりましたが、いまてすとをかくにんちゅうです。",
        sampleVi: "Implement đã xong, giờ mình đang kiểm tra test ạ.",
      },
      "Legacy plain hint <safe>",
    ]);
    expect(hintsHtml).toContain("&lt;A&gt;は終わりましたが");
    expect(hintsHtml).toContain("Ngữ pháp:");
    expect(hintsHtml).toContain("じっそうはおわりましたが");
    expect(hintsHtml).toContain("Legacy plain hint &lt;safe&gt;");

    const choicesHtml = renderKaiwaGuidedChoicesMessage([
      {
        jp: "今確認中です。",
        reading: "いまかくにんちゅうです。",
        vi: "Hiện mình đang kiểm tra ạ.",
        nuanceVi: "Lịch sự công sở",
      },
    ]);
    expect(choicesHtml).toContain("今確認中です。");
    expect(choicesHtml).toContain("いまかくにんちゅうです。");
    expect(choicesHtml).toContain("Hiện mình đang kiểm tra ạ.");
    expect(choicesHtml).toContain("Lịch sự công sở");

    const turnHtml = renderKaiwaTurnCard({
      scenarioTitle: "Họp sáng",
      turnNumber: 1,
      maxTurns: 4,
      output: {
        transcriptJp: "今確認中です。",
        transcriptVi: "Hiện mình đang kiểm tra ạ.",
        usedTargetWords: ["確認"],
        isUnderstandable: true,
        feedbackVi: "Dùng đúng mẫu rồi!",
        naturalSuggestionJp: "ただいま確認中です。",
        naturalSuggestionVi: "Hiện tại tôi đang xác nhận ạ.",
        shouldEnd: false,
        botReplyJp: "承知しました。",
        botReplyVi: "Tôi rõ rồi.",
        hints: [],
        guidedChoices: [],
      },
      newlyUsedWords: ["確認"],
      wasVoice: false,
      hideText: false,
      completed: false,
    });
    expect(turnHtml).toContain("Hiện mình đang kiểm tra ạ.");
    expect(turnHtml).toContain("Hiện tại tôi đang xác nhận ạ.");
  });
});
