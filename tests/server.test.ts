import { describe, expect, it, vi } from "vitest";
import { createLogger } from "../src/lib/logger.js";
import { createHttpServer } from "../src/server.js";

describe("Fastify HTTP Server Endpoints (TC-20)", () => {
  const logger = createLogger("silent");

  it("returns 200 on GET /health when DB is healthy", async () => {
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

  it("rejects POST /internal/cron/tick without valid X-Cron-Secret (401) and runs when valid (200)", async () => {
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
    expect(valid.json()).toMatchObject({ ok: true, summary: { sentDeliveries: 1 } });

    await app.close();
  });
});
