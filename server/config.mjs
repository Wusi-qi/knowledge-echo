import { existsSync } from "node:fs";
import { loadEnvFile } from "node:process";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(fileURLToPath(new URL("..", import.meta.url)));
const envFile = resolve(root, ".env");
if (existsSync(envFile)) loadEnvFile(envFile);

const number = (value, fallback) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
};
const boolean = (value, fallback = false) => {
  if (value === undefined || value === "") return fallback;
  return ["1", "true", "yes", "on"].includes(String(value).toLowerCase());
};

export function loadConfig(overrides = {}) {
  const production = (overrides.nodeEnv || process.env.NODE_ENV || "development") === "production";
  const base = {
    root,
    production,
    nodeEnv: production ? "production" : "development",
    host: process.env.HOST || "0.0.0.0",
    port: number(process.env.PORT, 4173),
    appOrigin: process.env.APP_ORIGIN || `http://127.0.0.1:${process.env.PORT || 4173}`,
    databasePath: process.env.DATABASE_PATH || resolve(root, "data", "knowledge-echo.db"),
    sessionDays: number(process.env.SESSION_DAYS, 30),
    cookieSecure: boolean(process.env.COOKIE_SECURE, production),
    trustProxy: number(process.env.TRUST_PROXY, 0),
    adminEmail: (process.env.ADMIN_EMAIL || "").trim().toLowerCase(),
    adminPassword: process.env.ADMIN_PASSWORD || "",
    requireEmailVerification: boolean(process.env.REQUIRE_EMAIL_VERIFICATION, false),
    mail: {
      host: process.env.SMTP_HOST || "",
      port: number(process.env.SMTP_PORT, 587),
      secure: boolean(process.env.SMTP_SECURE, false),
      user: process.env.SMTP_USER || "",
      pass: process.env.SMTP_PASS || "",
      from: process.env.MAIL_FROM || "Knowledge Echo <no-reply@example.com>"
    },
    ai: {
      enabled: boolean(process.env.AI_ENABLED, true),
      apiKey: process.env.AI_API_KEY || process.env.OPENAI_API_KEY || "",
      baseUrl: (process.env.AI_BASE_URL || "https://api.openai.com/v1").replace(/\/+$/, ""),
      model: process.env.AI_MODEL || "",
      apiStyle: (process.env.AI_API_STYLE || "").trim().toLowerCase(),
      timeoutMs: number(process.env.AI_TIMEOUT_MS, 30000),
      requireAuth: boolean(process.env.AI_REQUIRE_AUTH, true),
      dailyLimit: number(process.env.AI_DAILY_LIMIT, 30)
    },
    zhihu: {
      accessSecret: (process.env.ZHIHU_ACCESS_SECRET || "").trim(),
      timeoutMs: number(process.env.ZHIHU_TIMEOUT_MS, 5000)
    }
  };
  const config = {...base, ...overrides};
  config.appOrigin = String(config.appOrigin).replace(/\/+$/, "");
  return config;
}
