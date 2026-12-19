import { describe, expect, it, vi } from "vitest";
import { createLogger } from "../src/lib/logger.js";
import { createHttpServer } from "../src/server.js";

describe("Fastify HTTP Server Endpoints & Security Hardening (TC-20)", () => {
  const logger = createLogger("silent");

  it("returns 200 and security headers on GET /health when DB is healthy", async () => {
    const app = createHttpServer({
      botMode: "polling",
      cronSecret: "super-secret-cron-token",
      checkDatabaseHealth: vi.fn().mockResolvedValue(true),
      runSchedulerTick: vi.fn(),
      logger,
    });

    const res = await app.inject({ method: "GET", url: "/health" });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({ status: "ok", database: "ok", mode: "polling" });
    expect(res.headers["x-content-type-options"]).toBe("nosniff");
    expect(res.headers["x-frame-options"]).toBe("DENY");
    expect(res.headers["referrer-policy"]).toBe("no-referrer");
    expect(res.headers["cache-control"]).toBe("no-store");
    await app.close();
  });

  it("returns 503 on GET /health when DB is unreachable", async () => {
    const app = createHttpServer({
      botMode: "webhook",
      cronSecret: "super-secret-cron-token",
      checkDatabaseHealth: vi.fn().mockResolvedValue(false),
      runSchedulerTick: vi.fn(),
      logger,
    });

    const res = await app.inject({ method: "GET", url: "/health" });
    expect(res.statusCode).toBe(503);
    await app.close();
  });

  it("enforces X-Cron-Secret (401) and anti-brute-force rate limit (429) on POST /internal/cron/tick", async () => {
    const tickMock = vi.fn().mockResolvedValue({
      scannedUsers: 1,
      createdDeliveries: 1,
      sentDeliveries: 1,
      retriedDeliveries: 0,
      failedDeliveries: 0,
    });

    const app = createHttpServer({
      botMode: "webhook",
      cronSecret: "super-secret-cron-token",
      checkDatabaseHealth: vi.fn().mockResolvedValue(true),
      runSchedulerTick: tickMock,
      logger,
      cronRateLimitPerMin: 3,
    });

    const unauthMissing = await app.inject({ method: "POST", url: "/internal/cron/tick" });
    expect(unauthMissing.statusCode).toBe(401);

    const unauthWrong = await app.inject({
      method: "POST",
      url: "/internal/cron/tick",
      headers: { "x-cron-secret": "wrong-secret" },
    });
    expect(unauthWrong.statusCode).toBe(401);
    expect(tickMock).not.toHaveBeenCalled();

    const valid = await app.inject({
      method: "POST",
      url: "/internal/cron/tick",
      headers: { "x-cron-secret": "super-secret-cron-token" },
    });
    expect(valid.statusCode).toBe(200);
    expect(tickMock).toHaveBeenCalledTimes(1);

    // 4th request within the same minute triggers 429 rate limit
    const throttled = await app.inject({
      method: "POST",
      url: "/internal/cron/tick",
      headers: { "x-cron-secret": "super-secret-cron-token" },
    });
    expect(throttled.statusCode).toBe(429);

    await app.close();
  });
});
