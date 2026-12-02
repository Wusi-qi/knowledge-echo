import { randomUUID } from "node:crypto";
import {
  hashPassword,
  parseCookies,
  randomToken,
  sessionCookieName,
  serializeSessionCookie,
  sha256,
  verifyPassword
} from "./security.mjs";

export const publicUser = row => row && {
  id: row.id,
  email: row.email,
  displayName: row.display_name,
  role: row.role,
  emailVerified: Boolean(row.email_verified_at),
  createdAt: new Date(row.created_at).toISOString()
};

export function findUserByEmail(db, email) {
  return db.prepare("SELECT * FROM users WHERE email = ? COLLATE NOCASE").get(email);
}

export function findUserById(db, id) {
  return db.prepare("SELECT * FROM users WHERE id = ?").get(id);
}

export async function createUser(db, {
  email,
  password,
  displayName,
  role = "user",
  verified = false
}) {
  const now = Date.now();
  const id = randomUUID();
  const passwordHash = await hashPassword(password);
  db.prepare(`
    INSERT INTO users (
      id, email, password_hash, display_name, role, email_verified_at,
      created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(id, email.trim().toLowerCase(), passwordHash, displayName.trim(), role, verified ? now : null, now, now);
  return findUserById(db, id);
}

export async function authenticateUser(db, email, password) {
  const user = findUserByEmail(db, email);
  if (!user || !(await verifyPassword(password, user.password_hash))) return null;
  return user;
}

export function issueSession(db, config, userId) {
  const token = randomToken(32);
  const now = Date.now();
  const maxAgeSeconds = Math.max(1, config.sessionDays) * 24 * 60 * 60;
  const expiresAt = now + maxAgeSeconds * 1000;
  db.prepare(`
    INSERT INTO sessions (token_hash, user_id, created_at, last_seen_at, expires_at)
    VALUES (?, ?, ?, ?, ?)
  `).run(sha256(token), userId, now, now, expiresAt);
  db.prepare("DELETE FROM sessions WHERE expires_at <= ?").run(now);
  return {token, expiresAt, maxAgeSeconds};
}

export function clearSession(db, request) {
  const cookies = parseCookies(request.headers.cookie);
  const token = cookies.__Host_ke_session || cookies.ke_session;
  if (token) db.prepare("DELETE FROM sessions WHERE token_hash = ?").run(sha256(token));
}

export function attachSession(db, config) {
  return (request, _response, next) => {
    request.user = null;
    request.sessionToken = null;
    const cookies = parseCookies(request.headers.cookie);
    const token = cookies[sessionCookieName(config)];
    if (!token) return next();
    const row = db.prepare(`
      SELECT u.*, s.expires_at, s.last_seen_at
      FROM sessions s
      JOIN users u ON u.id = s.user_id
      WHERE s.token_hash = ?
    `).get(sha256(token));
    if (!row || row.expires_at <= Date.now()) {
      if (row) db.prepare("DELETE FROM sessions WHERE token_hash = ?").run(sha256(token));
      return next();
    }
    if (Date.now() - row.last_seen_at > 5 * 60 * 1000) {
      db.prepare("UPDATE sessions SET last_seen_at = ? WHERE token_hash = ?").run(Date.now(), sha256(token));
    }
    request.user = row;
    request.sessionToken = token;
    next();
  };
}

export function requireAuth(request, response, next) {
  if (!request.user) {
    response.status(401).json({
      error: {code: "AUTH_REQUIRED", message: "请先登录。", requestId: request.id}
    });
    return;
  }
  next();
}

export function requireAdmin(request, response, next) {
  if (!request.user || request.user.role !== "admin") {
    response.status(403).json({
      error: {code: "ADMIN_REQUIRED", message: "需要管理员权限。", requestId: request.id}
    });
    return;
  }
  next();
}

export function setSessionCookie(response, config, token, maxAgeSeconds) {
  response.setHeader("Set-Cookie", serializeSessionCookie(config, token, maxAgeSeconds));
}

export function clearSessionCookie(response, config) {
  response.setHeader(
    "Set-Cookie",
    serializeSessionCookie(config, "", 0)
  );
}

export async function ensureAdmin(db, config) {
  if (!config.adminEmail || !config.adminPassword) return null;
  const existing = findUserByEmail(db, config.adminEmail);
  if (existing) {
    if (existing.role !== "admin") {
      db.prepare("UPDATE users SET role = 'admin', email_verified_at = COALESCE(email_verified_at, ?), updated_at = ? WHERE id = ?")
        .run(Date.now(), Date.now(), existing.id);
    }
    return findUserById(db, existing.id);
  }
  return createUser(db, {
    email: config.adminEmail,
    password: config.adminPassword,
    displayName: "Administrator",
    role: "admin",
    verified: true
  });
}
