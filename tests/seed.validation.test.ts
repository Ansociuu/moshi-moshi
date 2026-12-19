import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { loadAndValidateSeedData } from "../prisma/seed/validate-seed.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

describe("Curated Seed Dataset Integrity", () => {
  it("validates all Kanji and N5-N2 + IT Japan vocab files with 100% Kanji coverage", () => {
    const dataDir = path.resolve(__dirname, "../prisma/seed/data");
    const result = loadAndValidateSeedData(dataDir);

    expect(result.kanji.length).toBeGreaterThanOrEqual(200);
    expect(result.vocab.length).toBe(135);
    expect(result.missingKanji).toEqual([]);

    const countsByLevel = new Map<string, number>();
    for (const v of result.vocab) {
      countsByLevel.set(v.jlptLevel, (countsByLevel.get(v.jlptLevel) ?? 0) + 1);
    }

    expect(countsByLevel.get("N5")).toBeGreaterThanOrEqual(25);
    expect(countsByLevel.get("N4")).toBeGreaterThanOrEqual(25);
    expect(countsByLevel.get("N3")).toBeGreaterThanOrEqual(30);
    expect(countsByLevel.get("N2")).toBeGreaterThanOrEqual(30);
  });
});
