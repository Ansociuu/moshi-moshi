import { describe, expect, it } from "vitest";
import { parseEnv } from "../src/config/env.js";

const BASE_ENV = {
  NODE_ENV: "test",
  PORT: "3000",
  LOG_LEVEL: "silent",
  CRON_SECRET: "12345678-cron",
  BOT_TOKEN: "123456789:AABBCCDDEEFFGGHHIIJJKKLLMMNNOOPP",
  BOT_MODE: "polling",
  DATABASE_URL: "postgresql://u:p@localhost:5432/db",
  DATABASE_URL_UNPOOLED: "postgresql://u:p@localhost:5432/db",
};

describe("Env Security Validation", () => {
  it("fails closed when ALLOW_PUBLIC_SIGNUP=false and no allowed/admin Telegram ID is configured", () => {
    expect(() =>
      parseEnv({
        ...BASE_ENV,
        ALLOW_PUBLIC_SIGNUP: "false",
        ADMIN_TELEGRAM_IDS: "",
        ALLOWED_TELEGRAM_IDS: "",
      }),
    ).toThrow(/ADMIN_TELEGRAM_IDS/);
  });

  it("merges ADMIN_TELEGRAM_IDS and ALLOWED_TELEGRAM_IDS into allowedTelegramIdSet", () => {
    const env = parseEnv({
      ...BASE_ENV,
      ALLOW_PUBLIC_SIGNUP: "false",
      ADMIN_TELEGRAM_IDS: "1001",
      ALLOWED_TELEGRAM_IDS: "1002, 1003",
    });

    expect(env.ALLOW_PUBLIC_SIGNUP).toBe(false);
    expect(env.adminTelegramIdSet.has(BigInt(1001))).toBe(true);
    expect(env.allowedTelegramIdSet.has(BigInt(1001))).toBe(true);
    expect(env.allowedTelegramIdSet.has(BigInt(1002))).toBe(true);
    expect(env.allowedTelegramIdSet.has(BigInt(1003))).toBe(true);
  });

  it("requires WEBHOOK_URL and strong WEBHOOK_SECRET in webhook mode", () => {
    expect(() =>
      parseEnv({
        ...BASE_ENV,
        BOT_MODE: "webhook",
        ADMIN_TELEGRAM_IDS: "1001",
      }),
    ).toThrow(/WEBHOOK_URL/);
  });
});
