import { randomBytes, randomUUID } from "node:crypto";
import { resolve } from "node:path";
import express from "express";
import helmet from "helmet";
import { z } from "zod";
import {
  authenticateUser,
  attachSession,
  clearSession,
  clearSessionCookie,
  createUser,
  ensureAdmin,
  findUserByEmail,
  findUserById,
  issueSession,
  publicUser,
  requireAdmin,
  requireAuth,
  setSessionCookie
} from "./auth.mjs";
import { createAiService } from "./ai.mjs";
import { createContentService } from "./content.mjs";
import { openDatabase, migrateDatabase } from "./db.mjs";
import { createMailer } from "./mailer.mjs";
import { logger } from "./logger.mjs";
import { createRehearsalCases } from "./rehearsal.mjs";
import { createZhihuSearch } from "./zhihu.mjs";
import { hashPassword, MemoryRateLimiter, randomToken, sha256 } from "./security.mjs";

const emailSchema = z.string().trim().email().max(254).transform(value => value.toLowerCase());
const passwordSchema = z.string().min(10).max(200);
const displayNameSchema = z.string().trim().min(1).max(60);
const questionSchema = z.string().trim().min(1).max(2000);
const idSchema = z.string().regex(/^[a-z][a-z0-9_-]{0,63}$/);
const unsafeMethods = new Set(["POST", "PUT", "PATCH", "DELETE"]);

function parse(schema, value) {
  const result = schema.safeParse(value);
  if (result.success) return {value: result.data};
  return {
    error: result.error.issues.map(issue => ({
      path: issue.path.join("."),
      message: issue.message
    }))
  };
}

function apiError(response, request, status, code, message, details) {
  response.status(status).json({
    error: {code, message, requestId: request.id, ...(details ? {details} : {})}
  });
}

export async function createApplication({config, databasePath} = {}) {
  if (!config) throw new Error("config is required");
  const db = openDatabase(databasePath || config.databasePath);
  migrateDatabase(db);
  const content = createContentService(db, config);
  content.seedCases();
  await ensureAdmin(db, config);
  const mailer = createMailer(config);
  if (config.requireEmailVerification && !mailer.configured) {
    throw new Error("Email verification is required but SMTP is not configured");
  }
  const ai = createAiService(db, config);
  const rehearsalCases = createRehearsalCases(config.root);
  const zhihuSearch = createZhihuSearch(config.zhihu);
  const app = express();
  app.disable("x-powered-by");
  app.set("trust proxy", config.trustProxy);

  const authLimiter = new MemoryRateLimiter({windowMs: 15 * 60 * 1000, max: 20});
  const aiLimiter = new MemoryRateLimiter({windowMs: 60 * 60 * 1000, max: 30});
  const writeLimiter = new MemoryRateLimiter({windowMs: 60 * 1000, max: 120});

  app.use((request, response, next) => {
    request.id = request.get("x-request-id")?.slice(0, 100) || randomUUID();
    response.setHeader("X-Request-Id", request.id);
    response.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
    const started = Date.now();
    response.on("finish", () => {
      logger.info("http.request", {
        requestId: request.id,
        method: request.method,
        path: request.path,
        status: response.statusCode,
        durationMs: Date.now() - started,
        userId: request.user?.id || null
      });
    });
    next();
  });
  app.use(helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'", "'unsafe-inline'", "'wasm-unsafe-eval'", "https://cdn.jsdelivr.net"],
        styleSrc: ["'self'", "'unsafe-inline'"],
        imgSrc: ["'self'", "data:", "blob:"],
        fontSrc: ["'self'", "data:"],
        connectSrc: ["'self'", "blob:", "https://cdn.jsdelivr.net"],
        workerSrc: ["'self'", "blob:"],
        frameSrc: ["'self'"],
        objectSrc: ["'none'"],
        baseUri: ["'none'"],
        frameAncestors: ["'none'"],
        formAction: ["'self'"]
      }
    },
    crossOriginEmbedderPolicy: false
  }));
  app.use(attachSession(db, config));
  app.use("/api", (_request, response, next) => {
    response.setHeader("Cache-Control", "no-store");
    next();
  });
  app.use("/api", (request, response, next) => {
    if (!unsafeMethods.has(request.method)) return next();
    if (request.get("x-knowledge-echo") !== "1") {
      return apiError(response, request, 403, "CSRF_REJECTED", "请求缺少安全标记。");
    }
    const source = request.get("origin") || request.get("referer");
    if (!source) return apiError(response, request, 403, "ORIGIN_REQUIRED", "请求缺少来源信息。");
    try {
      const origin = new URL(source).origin;
      const ownOrigin = `${request.protocol}://${request.get("host")}`;
      if (![config.appOrigin, ownOrigin].includes(origin)) {
        return apiError(response, request, 403, "ORIGIN_REJECTED", "请求来源不受信任。");
      }
    } catch {
      return apiError(response, request, 403, "ORIGIN_REJECTED", "请求来源无效。");
    }
    next();
  });
  app.use(express.json({limit: "256kb"}));

  const logoutResponse = (request, response) => {
    clearSession(db, request);
    clearSessionCookie(response, config);
    response.json({ok: true});
  };

  app.get("/healthz", (_request, response) => {
    db.prepare("SELECT 1 AS ok").get();
    response.json({
      status: "ok",
      version: process.env.npm_package_version || "1.0.0",
      uptime: Math.round(process.uptime())
    });
  });

  app.get("/api/config", (_request, response) => {
    response.json({
      appName: "知识回响",
      aiEnabled: Boolean(config.ai.enabled && config.ai.apiKey && config.ai.model),
      aiRequireAuth: config.ai.requireAuth,
      emailVerificationRequired: config.requireEmailVerification
    });
  });

  app.get("/api/catalog", (_request, response) => {
    response.json({
      version: 1,
      cases: content.listPublicCases(),
      templates: content.templates.templates
    });
  });

  app.get("/api/auth/session", (request, response) => {
    response.json({
      user: request.user ? publicUser(request.user) : null,
      emailVerificationRequired: config.requireEmailVerification
    });
  });

  app.post("/api/auth/register", authLimiter.middleware(), async (request, response) => {
    const email = parse(emailSchema, request.body?.email);
    const password = parse(passwordSchema, request.body?.password);
    const displayName = parse(displayNameSchema, request.body?.displayName || String(request.body?.email || "").split("@")[0]);
    if (email.error || password.error || displayName.error) {
      return apiError(response, request, 400, "INVALID_INPUT", "注册信息不完整。", {
        email: email.error,
        password: password.error,
        displayName: displayName.error
      });
    }
    if (findUserByEmail(db, email.value)) {
      return apiError(response, request, 409, "EMAIL_EXISTS", "该邮箱已经注册。");
    }
    try {
      let user = await createUser(db, {
        email: email.value,
        password: password.value,
        displayName: displayName.value,
        verified: !config.requireEmailVerification
      });
      let verificationSent = false;
      if (config.requireEmailVerification) {
        const token = randomToken(32);
        db.prepare(`
          UPDATE users SET verification_token_hash = ?, verification_expires_at = ?, updated_at = ?
          WHERE id = ?
        `).run(sha256(token), Date.now() + 24 * 60 * 60 * 1000, Date.now(), user.id);
        await mailer.sendVerification(user.email, token);
        verificationSent = true;
      } else {
        const session = issueSession(db, config, user.id);
        setSessionCookie(response, config, session.token, session.maxAgeSeconds);
      }
      user = findUserById(db, user.id);
      db.prepare(`
        INSERT INTO audit_logs (id, actor_id, action, target_type, target_id, details_json, created_at)
        VALUES (?, ?, 'user.register', 'user', ?, NULL, ?)
      `).run(randomUUID(), user.id, user.id, Date.now());
      response.status(201).json({
        user: publicUser(user),
        verificationRequired: config.requireEmailVerification,
        verificationSent
      });
    } catch (error) {
      logger.error("auth.register_failed", {requestId: request.id, error: error.message});
      apiError(response, request, 503, "REGISTRATION_FAILED", "暂时无法完成注册，请稍后再试。");
    }
  });

  app.post("/api/auth/login", authLimiter.middleware(), async (request, response) => {
    const email = parse(emailSchema, request.body?.email);
    const password = parse(z.string().min(1).max(200), request.body?.password);
    if (email.error || password.error) {
      return apiError(response, request, 400, "INVALID_CREDENTIALS", "邮箱或密码无效。");
    }
    const user = await authenticateUser(db, email.value, password.value);
    if (!user) return apiError(response, request, 401, "INVALID_CREDENTIALS", "邮箱或密码无效。");
    if (config.requireEmailVerification && !user.email_verified_at) {
      return apiError(response, request, 403, "EMAIL_UNVERIFIED", "请先验证邮箱。");
    }
    const session = issueSession(db, config, user.id);
    setSessionCookie(response, config, session.token, session.maxAgeSeconds);
    response.json({user: publicUser(user)});
  });

  app.post("/api/auth/logout", logoutResponse);

  app.post("/api/auth/verify-email", authLimiter.middleware(), async (request, response) => {
    const token = parse(z.string().min(20).max(200), request.body?.token);
    if (token.error) return apiError(response, request, 400, "INVALID_TOKEN", "验证链接无效。");
    const user = db.prepare(`
      SELECT * FROM users WHERE verification_token_hash = ? AND verification_expires_at > ?
    `).get(sha256(token.value), Date.now());
    if (!user) return apiError(response, request, 400, "INVALID_TOKEN", "验证链接无效或已过期。");
    db.prepare(`
      UPDATE users SET email_verified_at = ?, verification_token_hash = NULL,
        verification_expires_at = NULL, updated_at = ? WHERE id = ?
    `).run(Date.now(), Date.now(), user.id);
    const session = issueSession(db, config, user.id);
    setSessionCookie(response, config, session.token, session.maxAgeSeconds);
    response.json({user: publicUser(findUserById(db, user.id))});
  });

  app.post("/api/auth/resend-verification", authLimiter.middleware(), async (request, response) => {
    const email = parse(emailSchema, request.body?.email);
    if (email.error) return response.json({ok: true});
    const user = findUserByEmail(db, email.value);
    if (user && !user.email_verified_at) {
      const token = randomToken(32);
      db.prepare(`
        UPDATE users SET verification_token_hash = ?, verification_expires_at = ?, updated_at = ?
        WHERE id = ?
      `).run(sha256(token), Date.now() + 24 * 60 * 60 * 1000, Date.now(), user.id);
      await mailer.sendVerification(user.email, token).catch(error => {
        logger.error("mail.verification_failed", {requestId: request.id, error: error.message});
      });
    }
    response.json({ok: true});
  });

  app.post("/api/auth/request-password-reset", authLimiter.middleware(), async (request, response) => {
    const email = parse(emailSchema, request.body?.email);
    if (email.error) return response.json({ok: true});
    const user = findUserByEmail(db, email.value);
    if (user) {
      const token = randomToken(32);
      db.prepare(`
        UPDATE users SET reset_token_hash = ?, reset_expires_at = ?, updated_at = ? WHERE id = ?
      `).run(sha256(token), Date.now() + 60 * 60 * 1000, Date.now(), user.id);
      await mailer.sendPasswordReset(user.email, token).catch(error => {
        logger.error("mail.reset_failed", {requestId: request.id, error: error.message});
      });
    }
    response.json({ok: true});
  });

  app.post("/api/auth/reset-password", authLimiter.middleware(), async (request, response) => {
    const token = parse(z.string().min(20).max(200), request.body?.token);
    const password = parse(passwordSchema, request.body?.password);
    if (token.error || password.error) {
      return apiError(response, request, 400, "INVALID_RESET", "重置链接或密码无效。");
    }
    const user = db.prepare(`
      SELECT * FROM users WHERE reset_token_hash = ? AND reset_expires_at > ?
    `).get(sha256(token.value), Date.now());
    if (!user) return apiError(response, request, 400, "INVALID_RESET", "重置链接无效或已过期。");
    db.prepare(`
      UPDATE users SET password_hash = ?, reset_token_hash = NULL, reset_expires_at = NULL,
        email_verified_at = COALESCE(email_verified_at, ?), updated_at = ? WHERE id = ?
    `).run(await hashPassword(password.value), Date.now(), Date.now(), user.id);
    db.prepare("DELETE FROM sessions WHERE user_id = ?").run(user.id);
    const session = issueSession(db, config, user.id);
    setSessionCookie(response, config, session.token, session.maxAgeSeconds);
    response.json({user: publicUser(findUserById(db, user.id))});
  });

  app.delete("/api/account", requireAuth, async (request, response) => {
    const password = parse(z.string().min(1).max(200), request.body?.password);
    if (password.error || !(await authenticateUser(db, request.user.email, password.value))) {
      return apiError(response, request, 403, "INVALID_PASSWORD", "密码不正确。");
    }
    db.prepare("DELETE FROM ai_runs WHERE user_id = ?").run(request.user.id);
    db.prepare("DELETE FROM users WHERE id = ?").run(request.user.id);
    clearSessionCookie(response, config);
    response.json({ok: true});
  });

  app.put("/api/me/password", requireAuth, authLimiter.middleware(), async (request, response) => {
    const currentPassword = parse(z.string().min(1).max(200), request.body?.currentPassword);
    const newPassword = parse(passwordSchema, request.body?.newPassword);
    if (currentPassword.error || newPassword.error) {
      return apiError(response, request, 400, "INVALID_PASSWORD", "密码格式无效。");
    }
    if (!(await authenticateUser(db, request.user.email, currentPassword.value))) {
      return apiError(response, request, 403, "INVALID_PASSWORD", "当前密码不正确。");
    }
    db.prepare("UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?")
      .run(await hashPassword(newPassword.value), Date.now(), request.user.id);
    const currentHash = request.sessionToken ? sha256(request.sessionToken) : "";
    db.prepare("DELETE FROM sessions WHERE user_id = ? AND token_hash <> ?").run(request.user.id, currentHash);
    response.json({ok: true});
  });

  app.get("/api/me/export", requireAuth, (request, response) => {
    const savedIds = db.prepare("SELECT case_id FROM saved_cases WHERE user_id = ?").all(request.user.id).map(row => row.case_id);
    const exploration = db.prepare("SELECT state_json FROM exploration_states WHERE user_id = ?").all(request.user.id)
      .map(row => JSON.parse(row.state_json));
    const aiRuns = db.prepare(`
      SELECT case_id, node_id, question, status, model, created_at
      FROM ai_runs WHERE user_id = ? ORDER BY created_at
    `).all(request.user.id).map(row => ({
      caseId: row.case_id,
      nodeId: row.node_id,
      question: row.question,
      status: row.status,
      model: row.model,
      createdAt: new Date(row.created_at).toISOString()
    }));
    response.setHeader("Content-Disposition", `attachment; filename="knowledge-echo-${request.user.id}.json"`);
    response.json({exportedAt: new Date().toISOString(), user: publicUser(request.user), savedIds, exploration, aiRuns});
  });

  app.get("/api/me/state", requireAuth, (request, response) => {
    const savedIds = db.prepare("SELECT case_id FROM saved_cases WHERE user_id = ? ORDER BY created_at")
      .all(request.user.id)
      .map(row => row.case_id);
    const explorationRow = db.prepare(
      "SELECT state_json FROM exploration_states WHERE user_id = ? AND case_id = 'sleep'"
    ).get(request.user.id);
    response.json({
      savedIds,
      exploration: explorationRow ? JSON.parse(explorationRow.state_json) : null,
      updatedAt: new Date().toISOString()
    });
  });

  app.put("/api/me/state", requireAuth, writeLimiter.middleware(), (request, response) => {
    const stateSchema = z.object({
      accountId: z.string().uuid(),
      savedIds: z.array(idSchema).max(100).default([]),
      exploration: z.any().nullable().optional()
    });
    const state = parse(stateSchema, request.body || {});
    if (state.error) return apiError(response, request, 400, "INVALID_STATE", "保存状态无效。", state.error);
    if (state.value.accountId !== request.user.id) {
      return apiError(response, request, 409, "ACCOUNT_MISMATCH", "账户状态与当前登录账户不一致。");
    }
    const validIds = [...new Set(state.value.savedIds)].filter(id =>
      db.prepare("SELECT 1 FROM cases WHERE id = ? AND public = 1").get(id)
    );
    const now = Date.now();
    db.exec("BEGIN IMMEDIATE");
    try {
      db.prepare("DELETE FROM saved_cases WHERE user_id = ?").run(request.user.id);
      const insert = db.prepare("INSERT INTO saved_cases (user_id, case_id, created_at) VALUES (?, ?, ?)");
      for (const id of validIds) insert.run(request.user.id, id, now);
      if (state.value.exploration && typeof state.value.exploration === "object") {
        const serialized = JSON.stringify(state.value.exploration);
        if (serialized.length > 200_000) throw new Error("Exploration state is too large");
        db.prepare(`
          INSERT INTO exploration_states (user_id, case_id, state_json, updated_at)
          VALUES (?, 'sleep', ?, ?)
          ON CONFLICT(user_id, case_id) DO UPDATE SET
            state_json = excluded.state_json,
            updated_at = excluded.updated_at
        `).run(request.user.id, serialized, now);
      }
      db.exec("COMMIT");
      response.json({ok: true, savedIds: validIds});
    } catch (error) {
      db.exec("ROLLBACK");
      apiError(response, request, 400, "INVALID_STATE", error.message === "Exploration state is too large"
        ? "探索记录过大。"
        : "保存状态失败。");
    }
  });

  app.post("/api/ai/explore", aiLimiter.middleware(request =>
    request.user ? `user:${request.user.id}` : `ip:${request.ip}`
  ), async (request, response) => {
    if (config.ai.requireAuth && !request.user) {
      return apiError(response, request, 401, "AUTH_REQUIRED", "登录后可以使用 AI 探索。");
    }
    const body = parse(z.object({
      caseId: idSchema,
      nodeId: idSchema,
      question: questionSchema,
      accountId: z.string().uuid().nullable().optional()
    }), request.body);
    if (body.error) return apiError(response, request, 400, "INVALID_INPUT", "问题或节点无效。", body.error);
    if (request.user && body.value.accountId !== request.user.id) {
      return apiError(response, request, 409, "ACCOUNT_MISMATCH", "探索请求与当前登录账户不一致。");
    }
    const currentCase = content.getCase(body.value.caseId, false);
    if (!currentCase) return apiError(response, request, 404, "CASE_NOT_FOUND", "案例不存在或尚未发布。");
    let explorationState = null;
    if (request.user) {
      const stateRow = db.prepare(
        "SELECT state_json FROM exploration_states WHERE user_id = ? AND case_id = ?"
      ).get(request.user.id, body.value.caseId);
      if (stateRow) {
        try {
          explorationState = JSON.parse(stateRow.state_json);
        } catch {
          return apiError(response, request, 409, "INVALID_EXPLORATION_STATE", "个人探索记录损坏，请重置后重试。");
        }
      }
    }
    try {
      const result = await ai.explore({
        userId: request.user?.id || null,
        caseData: currentCase.data,
        nodeId: body.value.nodeId,
        question: body.value.question,
        explorationState
      });
      response.json(result);
    } catch (error) {
      logger.warn("ai.explore_failed", {
        requestId: request.id,
        code: error.code || "AI_ERROR",
        userId: request.user?.id || null
      });
      apiError(
        response,
        request,
        error.status || 500,
        error.code || "AI_ERROR",
        error.message || "AI 服务暂时不可用。"
      );
    }
  });

  app.post("/api/ai/rehearsal", aiLimiter.middleware(request =>
    request.user ? `user:${request.user.id}` : `ip:${request.ip}`
  ), async (request, response) => {
    if (config.ai.requireAuth && !request.user) {
      return apiError(response, request, 401, "AUTH_REQUIRED", "登录后可以使用 AI 探索。");
    }
    const body = parse(z.object({
      caseId: idSchema,
      nodeId: idSchema,
      question: questionSchema,
      history: z.array(z.unknown()).max(30).optional(),
      accountId: z.string().uuid().nullable().optional()
    }), request.body);
    if (body.error) return apiError(response, request, 400, "INVALID_INPUT", "问题或节点无效。", body.error);
    if (request.user && body.value.accountId !== request.user.id) {
      return apiError(response, request, 409, "ACCOUNT_MISMATCH", "探索请求与当前登录账户不一致。");
    }
    const caseData = rehearsalCases.get(body.value.caseId);
    if (!caseData) return apiError(response, request, 404, "CASE_NOT_FOUND", "演示案例不存在。");
    let searchFragments = [];
    try {
      searchFragments = await zhihuSearch.search(body.value.question, 6);
    } catch (error) {
      logger.warn("zhihu.search_failed", {requestId: request.id, code: error.code || "ZHIHU_ERROR"});
    }
    const knownUrls = new Set((caseData.sourceFragments || []).map(fragment => fragment.url).filter(Boolean));
    const extraFragments = searchFragments.filter(fragment => !knownUrls.has(fragment.url)).slice(0, 4);
    const exploreData = extraFragments.length
      ? {...caseData, sourceFragments: [...(caseData.sourceFragments || []), ...extraFragments]}
      : caseData;
    const baseInstructions = "当前为产品演示案例，节点讲解文字为教学示意。回答可以结合通用知识解释问题，但不得虚构知乎作者、原文引文、统计或医学结论；sourceRefs 仍只能使用提供的来源片段，最多选择 2 条最相关的片段。add 的标题要概括问题主题，避免与已有节点重复；text 控制在 300 字以内，面向普通读者。";
    const extraInstructions = extraFragments.length
      ? `${baseInstructions} 可用来源中 id 以 zhihu- 开头的是知乎搜索结果摘要（来自公开回答，并非完整原文），仅在确实相关时引用，优先引用能直接支撑结论的 1-2 条。`
      : baseInstructions;
    try {
      const exploreOnce = () => ai.explore({
        userId: request.user?.id || null,
        caseData: exploreData,
        nodeId: body.value.nodeId,
        question: body.value.question,
        explorationState: {turns: body.value.history || []},
        extraInstructions
      });
      let result;
      try {
        result = await exploreOnce();
      } catch (error) {
        if (error.code !== "AI_INVALID_RESPONSE") throw error;
        result = await exploreOnce();
      }
      let patch = result.patch;
      if (patch.type === "answer" || patch.type === "supplement") {
        patch = {
          ...patch,
          type: "add",
          id: `personal-${randomBytes(5).toString("hex")}`,
          target: body.value.nodeId,
          title: body.value.question.replace(/\s+/g, " ").trim().slice(0, 60) || "AI 追问",
          presentation: {type: "article"}
        };
        return response.json({...result, patch, answer: patch.text});
      }
      if (patch.type === "add") {
        patch = {...patch, target: body.value.nodeId};
      }
      response.json({...result, patch, answer: patch.text});
    } catch (error) {
      logger.warn("ai.rehearsal_failed", {
        requestId: request.id,
        code: error.code || "AI_ERROR",
        userId: request.user?.id || null
      });
      apiError(
        response,
        request,
        error.status || 500,
        error.code || "AI_ERROR",
        error.message || "AI 服务暂时不可用。"
      );
    }
  });

  app.get("/api/admin/cases", requireAdmin, (_request, response) => {
    response.json({cases: content.listAdminCases()});
  });

  app.put("/api/admin/cases/:id", requireAdmin, writeLimiter.middleware(), (request, response) => {
    const id = parse(idSchema, request.params.id);
    if (id.error) return apiError(response, request, 400, "INVALID_ID", "案例 ID 无效。");
    const payload = parse(z.object({
      entry: z.record(z.string(), z.any()),
      data: z.record(z.string(), z.any()),
      publish: z.boolean().default(false)
    }), request.body);
    if (payload.error) return apiError(response, request, 400, "INVALID_CASE", "案例数据无效。", payload.error);
    if (payload.value.entry.id !== id.value || payload.value.data.id !== id.value) {
      return apiError(response, request, 400, "ID_MISMATCH", "URL、entry 和 data 的案例 ID 必须一致。");
    }
    const result = content.upsertCase(payload.value.entry, payload.value.data, payload.value.publish, request.user.id);
    if (!result.valid) {
      return apiError(response, request, 422, "CASE_VALIDATION_FAILED", "案例未通过校验。", result.errors);
    }
    db.prepare(`
      INSERT INTO audit_logs (id, actor_id, action, target_type, target_id, details_json, created_at)
      VALUES (?, ?, 'case.upsert', 'case', ?, ?, ?)
    `).run(randomUUID(), request.user.id, id.value, JSON.stringify({publish: payload.value.publish}), Date.now());
    response.json({ok: true, case: content.getCase(id.value, true)});
  });

  app.patch("/api/admin/cases/:id/publish", requireAdmin, writeLimiter.middleware(), (request, response) => {
    const id = parse(idSchema, request.params.id);
    const publish = parse(z.boolean(), request.body?.publish);
    if (id.error || publish.error) return apiError(response, request, 400, "INVALID_INPUT", "发布参数无效。");
    const result = content.setPublished(id.value, publish.value, request.user.id);
    if (result === false) return apiError(response, request, 404, "CASE_NOT_FOUND", "案例不存在。");
    if (result !== true) return apiError(response, request, 422, "CASE_VALIDATION_FAILED", "案例未通过校验。", result.errors);
    db.prepare(`
      INSERT INTO audit_logs (id, actor_id, action, target_type, target_id, details_json, created_at)
      VALUES (?, ?, 'case.publish', 'case', ?, ?, ?)
    `).run(randomUUID(), request.user.id, id.value, JSON.stringify({publish: publish.value}), Date.now());
    response.json({ok: true, public: publish.value});
  });

  app.get("/api/admin/ai-runs", requireAdmin, (_request, response) => {
    const runs = db.prepare(`
      SELECT id, user_id, case_id, node_id, question, status, model, error_code, latency_ms, created_at
      FROM ai_runs ORDER BY created_at DESC LIMIT 100
    `).all().map(row => ({
      id: row.id,
      userId: row.user_id,
      caseId: row.case_id,
      nodeId: row.node_id,
      question: row.question,
      status: row.status,
      model: row.model,
      errorCode: row.error_code,
      latencyMs: row.latency_ms,
      createdAt: new Date(row.created_at).toISOString()
    }));
    response.json({runs});
  });

  app.get("/api/admin/metrics", requireAdmin, (_request, response) => {
    response.json({
      users: Number(db.prepare("SELECT COUNT(*) AS count FROM users").get().count),
      cases: Number(db.prepare("SELECT COUNT(*) AS count FROM cases WHERE public = 1").get().count),
      aiRuns24h: Number(db.prepare("SELECT COUNT(*) AS count FROM ai_runs WHERE created_at >= ?")
        .get(Date.now() - 24 * 60 * 60 * 1000).count)
    });
  });

  for (const page of [
    "index.html",
    "case-lab.html",
    "account.html",
    "admin.html",
    "privacy.html",
    "terms.html"
  ]) {
    app.get(`/${page}`, (_request, response) => {
      response.sendFile(resolve(config.root, page));
    });
  }
  app.get("/", (_request, response) => response.sendFile(resolve(config.root, "index.html")));
  for (const asset of ["app.js", "account.js", "admin.js", "portal.css"]) {
    app.get(`/${asset}`, (_request, response) => response.sendFile(resolve(config.root, asset)));
  }
  app.get("/favicon.svg", (_request, response) => response.sendFile(resolve(config.root, "favicon.svg")));
  app.get("/robots.txt", (_request, response) => response.sendFile(resolve(config.root, "robots.txt")));
  app.get("/assets/motion-lab.html", (_request, response) => {
    response.setHeader("Content-Security-Policy", [
      "default-src 'self'",
      "script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval' https://cdn.jsdelivr.net",
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data: blob:",
      "font-src 'self' data:",
      "connect-src 'self' blob: https://cdn.jsdelivr.net",
      "worker-src 'self' blob:",
      "frame-src 'self'",
      "object-src 'none'",
      "base-uri 'none'",
      "frame-ancestors 'self'",
      "form-action 'self'"
    ].join("; "));
    response.setHeader("X-Frame-Options", "SAMEORIGIN");
    response.sendFile(resolve(config.root, "assets", "motion-lab.html"));
  });
  app.use("/assets", express.static(resolve(config.root, "assets"), {
    dotfiles: "deny",
    etag: true,
    maxAge: "1h",
    immutable: false
  }));
  app.use("/cases", express.static(resolve(config.root, "cases"), {
    dotfiles: "deny",
    etag: true,
    maxAge: "5m"
  }));

  app.use("/api", (request, response) => {
    apiError(response, request, 404, "NOT_FOUND", "接口不存在。");
  });
  app.use((request, response) => {
    response.status(404).type("text").send("Not Found");
  });
  app.use((error, request, response, _next) => {
    logger.error("http.unhandled", {requestId: request.id, error: error.message, stack: error.stack});
    if (response.headersSent) return;
    if (error.type === "entity.too.large") {
      return apiError(response, request, 413, "PAYLOAD_TOO_LARGE", "请求内容过大。");
    }
    if (error instanceof SyntaxError && error.status === 400) {
      return apiError(response, request, 400, "INVALID_JSON", "JSON 格式无效。");
    }
    apiError(response, request, error.status || 500, "INTERNAL_ERROR", "服务器暂时无法处理请求。");
  });

  return {app, db, config, content, mailer, ai};
}
