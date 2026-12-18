import crypto from "node:crypto";
import Fastify, { type FastifyInstance } from "fastify";
import { webhookCallback, type Bot } from "grammy";
import type { BotContext } from "./bot/context.js";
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
    const headerVal = request.headers["x-cron-secret"];
    const provided = Array.isArray(headerVal) ? headerVal[0] : headerVal;

    if (!timingSafeEquals(provided, deps.cronSecret)) {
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
    app.post("/telegram/webhook", handleUpdate);
  }

  return app;
}
