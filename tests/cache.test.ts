import { describe, expect, it } from "vitest";
import { TtlLruCache } from "../src/lib/cache.js";

describe("TtlLruCache", () => {
  it("expires entries past TTL and evicts least-recently-used beyond capacity", () => {
    const cache = new TtlLruCache<string, number>(2, 1_000);

    cache.set("a", 1, 1_000, 100);
    cache.set("b", 2, 1_000, 200);
    // Access "a" so "b" becomes LRU
    expect(cache.get("a", 300)).toBe(1);

    cache.set("c", 3, 1_000, 400);
    expect(cache.get("b", 400)).toBeUndefined();
    expect(cache.get("a", 400)).toBe(1);
    expect(cache.get("c", 400)).toBe(3);

    // Past TTL for "a" (100 + 1000 = 1100)
    expect(cache.get("a", 1101)).toBeUndefined();
  });
});
