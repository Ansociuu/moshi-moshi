import crypto from "node:crypto";
import Fastify, { type FastifyInstance } from "fastify";
import { webhookCallback, type Bot } from "grammy";
import type { BotContext } from "./bot/context.js";
import { TtlLruCache } from "./lib/cache.js";
import type { AppLogger } from "./lib/logger.js";
import type { SchedulerTickSummary } from "./modules/scheduler/scheduler.service.js";

export interface ServerDependencies {
  botMode: "polling" | "webhook";
  cronSecret: string;
  webhookSecret?: string;
  checkDatabaseHealth: () => Promise<boolean>;
  runSchedulerTick: () => Promise<SchedulerTickSummary>;
  bot?: Bot<BotContext>;
  logger: AppLogger;
  /** Max requests per IP per minute on /internal/cron/tick (anti-brute-force) */
  cronRateLimitPerMin?: number;
}

export function timingSafeEquals(provided: string | undefined, expected: string): boolean {
  if (!provided) return false;
  const a = Buffer.from(provided, "utf8");
  const b = Buffer.from(expected, "utf8");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function createHttpServer(deps: ServerDependencies): FastifyInstance {
  const app = Fastify({
    logger: false,
    trustProxy: true,
    bodyLimit: 1_048_576, // 1 MiB strict payload ceiling
  });

  const cronMaxPerMin = deps.cronRateLimitPerMin ?? 30;
  const cronIpHits = new TtlLruCache<string, number[]>(2_000, 120_000);

  // Security headers on every HTTP response
  app.addHook("onSend", async (_request, reply, payload) => {
    reply.header("X-Content-Type-Options", "nosniff");
    reply.header("X-Frame-Options", "DENY");
    reply.header("Referrer-Policy", "no-referrer");
    reply.header("Cache-Control", "no-store");
    return payload;
  });

  // Never leak stack traces or internal DB details to HTTP clients
  app.setErrorHandler((err, _request, reply) => {
    deps.logger.error({ err }, "Unhandled HTTP server error");
    return reply.code(500).send({ error: "Internal Server Error" });
  });

  app.get("/health", async (_request, reply) => {
    try {
      const dbOk = await deps.checkDatabaseHealth();
      if (!dbOk) {
        return reply.code(503).send({
          status: "degraded",
          database: "unreachable",
          mode: deps.botMode,
          timestamp: new Date().toISOString(),
        });
      }

      return reply.code(200).send({
        status: "ok",
        database: "ok",
        mode: deps.botMode,
        timestamp: new Date().toISOString(),
      });
    } catch (err) {
      deps.logger.error({ err }, "Healthcheck failed");
      return reply.code(503).send({
        status: "error",
        database: "error",
        mode: deps.botMode,
        timestamp: new Date().toISOString(),
      });
    }
  });

  app.post("/internal/cron/tick", async (request, reply) => {
    const ip = request.ip || "unknown";
    const now = Date.now();
    const recent = (cronIpHits.get(ip, now) ?? []).filter((ts) => now - ts < 60_000);
    if (recent.length >= cronMaxPerMin) {
      deps.logger.warn({ ip }, "Rate limit exceeded on /internal/cron/tick");
      return reply.code(429).send({ error: "Too Many Requests" });
    }
    recent.push(now);
    cronIpHits.set(ip, recent, 120_000, now);

    const headerVal = request.headers["x-cron-secret"];
    const provided = Array.isArray(headerVal) ? headerVal[0] : headerVal;

    if (!timingSafeEquals(provided, deps.cronSecret)) {
      deps.logger.warn({ ip }, "Rejected unauthorized /internal/cron/tick attempt");
      return reply.code(401).send({ error: "Unauthorized" });
    }

    const summary = await deps.runSchedulerTick();
    deps.logger.info({ summary }, "External cron tick completed");
    return reply.code(200).send({ ok: true, summary });
  });

  if (deps.botMode === "webhook" && deps.bot) {
    const handleUpdate = webhookCallback(deps.bot, "fastify", {
      secretToken: deps.webhookSecret,
    });
    app.post("/telegram/webhook", async (request, reply) => {
      if (deps.webhookSecret) {
        const tokenHeader = request.headers["x-telegram-bot-api-secret-token"];
        const provided = Array.isArray(tokenHeader) ? tokenHeader[0] : tokenHeader;
        if (!timingSafeEquals(provided, deps.webhookSecret)) {
          deps.logger.warn({ ip: request.ip }, "Rejected unauthorized /telegram/webhook request");
          return reply.code(401).send({ error: "Unauthorized" });
        }
      }
      return handleUpdate(request, reply);
    });
  }

  return app;
}
