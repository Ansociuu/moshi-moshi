import { describe, expect, it } from "vitest";
import {
  daysUntil,
  getLocalDateParts,
  isWithinDeliveryWindow,
} from "../src/lib/timezone.js";

describe("Timezone & Catch-Up Window", () => {
  it("computes local date & time accurately across UTC midnight in Asia/Ho_Chi_Minh (+07:00)", () => {
    // 2026-12-18 18:30 UTC == 2026-12-19 01:30 Asia/Ho_Chi_Minh
    const utc = new Date("2026-12-18T18:30:00.000Z");
    const parts = getLocalDateParts(utc, "Asia/Ho_Chi_Minh");

    expect(parts.localDateStr).toBe("2026-12-19");
    expect(parts.localHHMM).toBe("01:30");
    expect(parts.localDateUtc.toISOString()).toBe("2026-12-19T00:00:00.000Z");
  });

  it("computes local date & time accurately in Asia/Tokyo (+09:00)", () => {
    const utc = new Date("2026-12-18T23:05:00.000Z");
    const parts = getLocalDateParts(utc, "Asia/Tokyo");

    expect(parts.localDateStr).toBe("2026-12-19");
    expect(parts.localHHMM).toBe("08:05");
  });

  it("enforces catch-up delivery window (TC-10)", () => {
    expect(isWithinDeliveryWindow("07:59", "08:00", "22:00")).toBe(false);
    expect(isWithinDeliveryWindow("08:00", "08:00", "22:00")).toBe(true);
    expect(isWithinDeliveryWindow("09:30", "08:00", "22:00")).toBe(true);
    expect(isWithinDeliveryWindow("22:00", "08:00", "22:00")).toBe(true);
    expect(isWithinDeliveryWindow("22:01", "08:00", "22:00")).toBe(false);
  });

  it("computes countdown days to JLPT N2 (2027-07-04)", () => {
    const now = new Date("2026-12-18T16:00:00.000Z"); // 23:00 VN on Dec 18, 2026
    const exam = new Date("2027-07-04T00:00:00.000Z");
    expect(daysUntil(exam, now, "Asia/Ho_Chi_Minh")).toBe(198);
  });
});
