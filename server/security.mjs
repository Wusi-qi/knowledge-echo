import { createHash, randomBytes, scrypt as scryptCallback, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";

const scrypt = promisify(scryptCallback);
export const sha256 = value => createHash("sha256").update(value).digest("hex");
export const randomToken = (bytes = 32) => randomBytes(bytes).toString("base64url");

export async function hashPassword(password) {
  const salt = randomBytes(16).toString("base64url");
  const derived = await scrypt(password, salt, 64, {N: 16384, r: 8, p: 1});
  return `scrypt$${salt}$${Buffer.from(derived).toString("base64url")}`;
}

export async function verifyPassword(password, encoded) {
  const [algorithm, salt, expected] = String(encoded || "").split("$");
  if (algorithm !== "scrypt" || !salt || !expected) return false;
  const actual = Buffer.from(await scrypt(password, salt, 64, {N: 16384, r: 8, p: 1}));
  const target = Buffer.from(expected, "base64url");
  return actual.length === target.length && timingSafeEqual(actual, target);
}

export function parseCookies(header = "") {
  const cookies = {};
  for (const part of header.split(";")) {
    const index = part.indexOf("=");
    if (index < 0) continue;
    const key = part.slice(0, index).trim();
    const value = part.slice(index + 1).trim();
    if (key) {
      try {
        cookies[key] = decodeURIComponent(value);
      } catch {
        cookies[key] = value;
      }
    }
  }
  return cookies;
}

export function sessionCookieName(config) {
  return config.cookieSecure ? "__Host-ke_session" : "ke_session";
}

export function serializeSessionCookie(config, token, maxAgeSeconds) {
  const parts = [
    `${sessionCookieName(config)}=${encodeURIComponent(token)}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    `Max-Age=${Math.max(0, maxAgeSeconds)}`
  ];
  if (config.cookieSecure) parts.push("Secure");
  return parts.join("; ");
}

export class MemoryRateLimiter {
  constructor({windowMs = 60_000, max = 60} = {}) {
    this.windowMs = windowMs;
    this.max = max;
    this.entries = new Map();
  }

  hit(key) {
    const now = Date.now();
    const current = this.entries.get(key);
    if (!current || current.resetAt <= now) {
      this.entries.set(key, {count: 1, resetAt: now + this.windowMs});
      return {allowed: true, remaining: this.max - 1, resetAt: now + this.windowMs};
    }
    current.count += 1;
    return {
      allowed: current.count <= this.max,
      remaining: Math.max(0, this.max - current.count),
      resetAt: current.resetAt
    };
  }

  middleware(keyFor = request => request.ip) {
    return (request, response, next) => {
      const result = this.hit(keyFor(request));
      response.setHeader("RateLimit-Limit", String(this.max));
      response.setHeader("RateLimit-Remaining", String(result.remaining));
      response.setHeader("RateLimit-Reset", String(Math.ceil(result.resetAt / 1000)));
      if (!result.allowed) {
        response.status(429).json({
          error: {
            code: "RATE_LIMITED",
            message: "请求过于频繁，请稍后再试。",
            requestId: request.id
          }
        });
        return;
      }
      next();
    };
  }
}
