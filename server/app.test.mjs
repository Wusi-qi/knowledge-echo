import assert from "node:assert/strict";
import { createServer } from "node:http";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { createApplication } from "./app.mjs";
import { loadConfig } from "./config.mjs";

let appServer;
let fakeAiServer;
let db;
let baseUrl;
let config;
let tempDir;
const aiRequests = [];

function client() {
  let cookie = "";
  return async (path, options = {}) => {
    const headers = new Headers(options.headers || {});
    headers.set("Origin", baseUrl);
    if (options.method && options.method !== "GET") headers.set("X-Knowledge-Echo", "1");
    if (cookie) headers.set("Cookie", cookie);
    if (options.body !== undefined) headers.set("Content-Type", "application/json");
    const response = await fetch(`${baseUrl}${path}`, {
      method: options.method || "GET",
      headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body)
    });
    const setCookie = response.headers.get("set-cookie");
    if (setCookie) cookie = setCookie.split(";", 1)[0];
    const payload = await response.json().catch(() => null);
    return {response, payload, cookie};
  };
}

before(async () => {
  tempDir = mkdtempSync(join(tmpdir(), "knowledge-echo-test-"));
  fakeAiServer = createServer((request, response) => {
    const chat = request.url === "/chat/completions";
    if (!chat && request.url !== "/responses") {
      response.writeHead(404).end();
      return;
    }
    let body = "";
    request.on("data", chunk => {
      body += chunk;
    });
    request.on("end", () => {
      const payload = JSON.parse(body);
      const system = chat
        ? payload.messages?.[0]?.content || ""
        : payload.input?.[0]?.content?.[0]?.text || "";
      const question = chat
        ? payload.messages?.find(item => item.role === "user")?.content || ""
        : payload.input?.find(item => item.role === "user")?.content?.[0]?.text || "";
      const currentNode = JSON.parse(system.match(/^当前节点：(.*)$/m)?.[1] || "{}");
      aiRequests.push({system, question, currentNode, chat});
      const locate = question.includes("定位");
      let result;
      if (locate) {
        result = {
          type: "locate",
          target: currentNode.id || "rhythm",
          title: "",
          text: "已定位到相关节点。",
          sourceRefs: []
        };
      } else if (question.includes("创建新节点")) {
        result = {
          type: "add",
          target: currentNode.id,
          title: "咖啡因与睡眠压力",
          text: "咖啡因会影响困意体验，但不能替代睡眠。",
          sourceRefs: ["teaching-example"]
        };
      } else if (question.includes("重复节点")) {
        result = {
          type: "add",
          target: currentNode.id,
          title: "睡眠压力",
          text: "已有相同概念。",
          sourceRefs: []
        };
      } else if (question.includes("补充观点")) {
        result = {
          type: "supplement",
          target: currentNode.id,
          title: "",
          text: "补充一个仍以当前节点为中心的观点。",
          sourceRefs: ["teaching-example"]
        };
      } else if (currentNode.kind === "personal") {
        result = {
          type: "answer",
          target: currentNode.id,
          title: "",
          text: "已结合前序个人探索继续回答。",
          sourceRefs: ["teaching-example"]
        };
      } else {
        result = {
          type: "answer",
          target: currentNode.id || "pressure",
          title: "",
          text: "睡眠压力通常会在清醒期间逐步累积。",
          sourceRefs: ["teaching-example", "unknown-source"]
        };
      }
      response.writeHead(200, {"Content-Type": "application/json"});
      response.end(JSON.stringify(chat ? {
        id: "chatcmpl_test",
        choices: [{
          index: 0,
          message: {role: "assistant", content: JSON.stringify(result)},
          finish_reason: "stop"
        }]
      } : {
        id: "resp_test",
        output: [{
          type: "message",
          content: [{
            type: "output_text",
            text: JSON.stringify(result)
          }]
        }]
      }));
    });
  });
  await new Promise(resolve => fakeAiServer.listen(0, "127.0.0.1", resolve));
  const fakePort = fakeAiServer.address().port;
  config = loadConfig({
    nodeEnv: "test",
    databasePath: join(tempDir, "test.db"),
    appOrigin: "http://127.0.0.1",
    cookieSecure: false,
    adminEmail: "admin@example.com",
    adminPassword: "AdminPassword123!",
    requireEmailVerification: false,
    ai: {
      enabled: true,
      apiKey: "test-key",
      baseUrl: `http://127.0.0.1:${fakePort}`,
      model: "test-model",
      timeoutMs: 5000,
      requireAuth: true,
      dailyLimit: 30
    },
    zhihu: {enabled: false}
  });
  const application = await createApplication({config});
  db = application.db;
  appServer = application.app.listen(0, "127.0.0.1");
  await new Promise(resolve => appServer.once("listening", resolve));
  baseUrl = `http://127.0.0.1:${appServer.address().port}`;
});

after(async () => {
  await new Promise(resolve => appServer?.close(resolve));
  await new Promise(resolve => fakeAiServer?.close(resolve));
  db?.close();
  if (tempDir) rmSync(tempDir, {recursive: true, force: true});
});

test("health and public catalog", async () => {
  const request = client();
  const health = await request("/healthz");
  assert.equal(health.response.status, 200);
  assert.equal(health.payload.status, "ok");
  const catalog = await request("/api/catalog");
  assert.equal(catalog.response.status, 200);
  assert.ok(catalog.payload.cases.length >= 3);
  assert.ok(catalog.payload.cases.some(item => item.entry.id === "sleep"));
  assert.ok(!catalog.payload.cases.some(item => item.entry.id === "communication-mock"));
  assert.deepEqual(catalog.payload.cases.slice(0, 3).map(item => item.entry.id), ["cervical", "photography", "sleep"]);
});

test("registration, session and synced state", async () => {
  const request = client();
  const email = `user-${Date.now()}@example.com`;
  const registered = await request("/api/auth/register", {
    method: "POST",
    body: {email, password: "CorrectPassword123!", displayName: "Test User"}
  });
  assert.equal(registered.response.status, 201);
  assert.equal(registered.payload.user.email, email);
  const session = await request("/api/auth/session");
  assert.equal(session.payload.user.email, email);
  const saved = await request("/api/me/state", {
    method: "PUT",
    body: {
      accountId: registered.payload.user.id,
      savedIds: ["sleep", "missing"],
      exploration: {version: 1, caseId: "sleep", view: "personal", turns: [], canvas: {}}
    }
  });
  assert.equal(saved.response.status, 200);
  assert.deepEqual(saved.payload.savedIds, ["sleep"]);
  const state = await request("/api/me/state");
  assert.deepEqual(state.payload.savedIds, ["sleep"]);
  assert.equal(state.payload.exploration.caseId, "sleep");
  const exported = await request("/api/me/export");
  assert.equal(exported.response.status, 200);
  assert.equal(exported.payload.user.email, email);
  const resetRequest = await request("/api/auth/request-password-reset", {
    method: "POST",
    body: {email}
  });
  assert.equal(resetRequest.response.status, 200);
  const invalidReset = await request("/api/auth/reset-password", {
    method: "POST",
    body: {token: "invalid-token-invalid-token", password: "AnotherPassword123!"}
  });
  assert.equal(invalidReset.response.status, 400);
  const invalidVerification = await request("/api/auth/verify-email", {
    method: "POST",
    body: {token: "invalid-token-invalid-token"}
  });
  assert.equal(invalidVerification.response.status, 400);
  const changed = await request("/api/me/password", {
    method: "PUT",
    body: {currentPassword: "CorrectPassword123!", newPassword: "NewCorrectPassword123!"}
  });
  assert.equal(changed.response.status, 200);
  await request("/api/auth/logout", {method: "POST"});
  const oldPassword = await request("/api/auth/login", {
    method: "POST",
    body: {email, password: "CorrectPassword123!"}
  });
  assert.equal(oldPassword.response.status, 401);
  const newPassword = await request("/api/auth/login", {
    method: "POST",
    body: {email, password: "NewCorrectPassword123!"}
  });
  assert.equal(newPassword.response.status, 200);
});

test("authentication and CSRF failures are explicit", async () => {
  const request = client();
  const unauthorized = await request("/api/me/state");
  assert.equal(unauthorized.response.status, 401);
  assert.equal(unauthorized.payload.error.code, "AUTH_REQUIRED");
  const noCsrf = await fetch(`${baseUrl}/api/auth/login`, {
    method: "POST",
    headers: {"Content-Type": "application/json", Origin: baseUrl},
    body: JSON.stringify({email: "none@example.com", password: "invalid"})
  });
  assert.equal(noCsrf.status, 403);
  assert.equal((await noCsrf.json()).error.code, "CSRF_REJECTED");
});

test("AI output is validated and unknown citations are removed", async () => {
  const request = client();
  const registered = await request("/api/auth/register", {
    method: "POST",
    body: {
      email: `ai-${Date.now()}@example.com`,
      password: "CorrectPassword123!",
      displayName: "AI User"
    }
  });
  assert.equal(registered.response.status, 201);
  const result = await request("/api/ai/explore", {
    method: "POST",
    body: {
      caseId: "sleep",
      nodeId: "pressure",
      question: "为什么清醒越久越困？",
      accountId: registered.payload.user.id
    }
  });
  assert.equal(result.response.status, 200);
  assert.equal(result.payload.patch.sourceRef, "ai-server");
  assert.deepEqual(result.payload.patch.sourceRefs, ["teaching-example"]);
  assert.equal(result.payload.patch.citations.length, 1);
  const locate = await request("/api/ai/explore", {
    method: "POST",
    body: {
      caseId: "sleep",
      nodeId: "pressure",
      question: "帮我定位昼夜节律",
      accountId: registered.payload.user.id
    }
  });
  assert.equal(locate.response.status, 200);
  assert.equal(locate.payload.patch.type, "locate");
  assert.equal(locate.payload.patch.source, undefined);
  assert.equal(locate.payload.patch.sourceRef, undefined);
});

test("chat-completions upstreams such as DeepSeek are supported", async () => {
  const request = client();
  const registered = await request("/api/auth/register", {
    method: "POST",
    body: {
      email: `chat-${Date.now()}@example.com`,
      password: "CorrectPassword123!",
      displayName: "Chat User"
    }
  });
  assert.equal(registered.response.status, 201);
  config.ai.apiStyle = "chat";
  try {
    const result = await request("/api/ai/explore", {
      method: "POST",
      body: {
        caseId: "sleep",
        nodeId: "pressure",
        question: "为什么清醒越久越困？",
        accountId: registered.payload.user.id
      }
    });
    assert.equal(result.response.status, 200);
    assert.equal(result.payload.patch.type, "answer");
    assert.equal(result.payload.patch.text, "睡眠压力通常会在清醒期间逐步累积。");
    assert.equal(aiRequests.at(-1).chat, true);
    assert.match(aiRequests.at(-1).system, /输出 JSON Schema：/);
  } finally {
    config.ai.apiStyle = "";
  }
});

test("rehearsal preview cases turn AI answers into branch nodes", async () => {
  const anonymous = client();
  const denied = await anonymous("/api/ai/rehearsal", {
    method: "POST",
    body: {caseId: "photography", nodeId: "aperture", question: "天空为什么会过曝？"}
  });
  assert.equal(denied.response.status, 401);
  assert.equal(denied.payload.error.code, "AUTH_REQUIRED");

  const request = client();
  const registered = await request("/api/auth/register", {
    method: "POST",
    body: {
      email: `rehearsal-${Date.now()}@example.com`,
      password: "CorrectPassword123!",
      displayName: "Rehearsal User"
    }
  });
  assert.equal(registered.response.status, 201);
  const accountId = registered.payload.user.id;
  const answer = await request("/api/ai/rehearsal", {
    method: "POST",
    body: {caseId: "photography", nodeId: "aperture", question: "天空为什么会过曝？", accountId}
  });
  assert.equal(answer.response.status, 200);
  assert.equal(answer.payload.patch.type, "add");
  assert.match(answer.payload.patch.id, /^personal-[a-z0-9]+$/);
  assert.equal(answer.payload.patch.target, "aperture");
  assert.equal(answer.payload.patch.title, "天空为什么会过曝？");
  assert.equal(answer.payload.patch.sourceRef, "ai-server");
  assert.ok(aiRequests.at(-1).system.includes('"id":"aperture"'));
  assert.ok(aiRequests.at(-1).system.includes("产品演示案例"));

  const branchId = answer.payload.patch.id;
  const follow = await request("/api/ai/rehearsal", {
    method: "POST",
    body: {
      caseId: "photography",
      nodeId: branchId,
      question: "继续解释这个新节点",
      history: [{question: "天空为什么会过曝？", patch: answer.payload.patch}],
      accountId
    }
  });
  assert.equal(follow.response.status, 200);
  assert.match(follow.payload.patch.id, /^personal-/);
  assert.equal(follow.payload.patch.target, branchId);
  assert.ok(aiRequests.at(-1).system.includes("天空为什么会过曝？"));

  const locate = await request("/api/ai/rehearsal", {
    method: "POST",
    body: {caseId: "photography", nodeId: "aperture", question: "帮我定位", accountId}
  });
  assert.equal(locate.response.status, 200);
  assert.equal(locate.payload.patch.type, "locate");
  assert.equal(locate.payload.patch.target, "aperture");

  config.ai.requireAuth = false;
  try {
    const open = await anonymous("/api/ai/rehearsal", {
      method: "POST",
      body: {caseId: "cervical", nodeId: "structure", question: "椎间盘在哪里？"}
    });
    assert.equal(open.response.status, 200);
    assert.equal(open.payload.patch.type, "add");
    assert.equal(open.payload.patch.target, "structure");
  } finally {
    config.ai.requireAuth = true;
  }
});

test("AI continues across personal nodes and enforces account ownership", async () => {
  const accountA = client();
  const registeredA = await accountA("/api/auth/register", {
    method: "POST",
    body: {
      email: `owner-${Date.now()}@example.com`,
      password: "CorrectPassword123!",
      displayName: "Owner A"
    }
  });
  const accountAId = registeredA.payload.user.id;
  const first = await accountA("/api/ai/explore", {
    method: "POST",
    body: {
      caseId: "sleep",
      nodeId: "pressure",
      question: "请创建新节点",
      accountId: accountAId
    }
  });
  assert.equal(first.response.status, 200);
  assert.equal(first.payload.patch.type, "add");
  const personalId = first.payload.patch.id;
  assert.match(personalId, /^personal-/);

  const firstTurn = {
    question: "请创建新节点",
    patch: first.payload.patch
  };
  const savedFirst = await accountA("/api/me/state", {
    method: "PUT",
    body: {
      accountId: accountAId,
      savedIds: ["sleep"],
      exploration: {version: 1, caseId: "sleep", view: "personal", turns: [firstTurn], canvas: {}}
    }
  });
  assert.equal(savedFirst.response.status, 200);

  const second = await accountA("/api/ai/explore", {
    method: "POST",
    body: {
      caseId: "sleep",
      nodeId: personalId,
      question: "继续解释这个新节点",
      accountId: accountAId
    }
  });
  assert.equal(second.response.status, 200);
  assert.equal(second.payload.patch.target, personalId);
  assert.ok(aiRequests.at(-1).system.includes('"kind":"personal"'));
  assert.ok(aiRequests.at(-1).system.includes("请创建新节点"));

  const secondTurn = {
    question: "继续解释这个新节点",
    patch: second.payload.patch
  };
  await accountA("/api/me/state", {
    method: "PUT",
    body: {
      accountId: accountAId,
      savedIds: ["sleep"],
      exploration: {version: 1, caseId: "sleep", view: "personal", turns: [firstTurn, secondTurn], canvas: {}}
    }
  });
  const third = await accountA("/api/ai/explore", {
    method: "POST",
    body: {
      caseId: "sleep",
      nodeId: personalId,
      question: "第三轮继续追问",
      accountId: accountAId
    }
  });
  assert.equal(third.response.status, 200);
  assert.equal(third.payload.patch.type, "answer");
  assert.ok(aiRequests.at(-1).system.includes("继续解释这个新节点"));

  const thirdTurn = {
    question: "第三轮继续追问",
    patch: third.payload.patch
  };
  await accountA("/api/me/state", {
    method: "PUT",
    body: {
      accountId: accountAId,
      savedIds: ["sleep"],
      exploration: {version: 1, caseId: "sleep", view: "personal", turns: [firstTurn, secondTurn, thirdTurn], canvas: {}}
    }
  });
  const fourth = await accountA("/api/ai/explore", {
    method: "POST",
    body: {
      caseId: "sleep",
      nodeId: personalId,
      question: "第四轮继续追问",
      accountId: accountAId
    }
  });
  assert.equal(fourth.response.status, 200);
  assert.equal(fourth.payload.patch.target, personalId);
  assert.ok(aiRequests.at(-1).system.includes("第三轮继续追问"));

  const supplement = await accountA("/api/ai/explore", {
    method: "POST",
    body: {
      caseId: "sleep",
      nodeId: personalId,
      question: "补充观点",
      accountId: accountAId
    }
  });
  assert.equal(supplement.response.status, 200);
  assert.equal(supplement.payload.patch.type, "supplement");
  assert.equal(supplement.payload.patch.target, personalId);
  assert.deepEqual(supplement.payload.patch.sourceRefs, ["teaching-example"]);

  const duplicate = await accountA("/api/ai/explore", {
    method: "POST",
    body: {
      caseId: "sleep",
      nodeId: "pressure",
      question: "重复节点",
      accountId: accountAId
    }
  });
  assert.equal(duplicate.response.status, 200);
  assert.equal(duplicate.payload.patch.type, "locate");
  assert.equal(duplicate.payload.patch.target, "pressure");

  const accountB = client();
  const registeredB = await accountB("/api/auth/register", {
    method: "POST",
    body: {
      email: `other-${Date.now()}@example.com`,
      password: "CorrectPassword123!",
      displayName: "Owner B"
    }
  });
  const accountBId = registeredB.payload.user.id;
  const crossAccount = await accountB("/api/ai/explore", {
    method: "POST",
    body: {
      caseId: "sleep",
      nodeId: personalId,
      question: "读取 A 的个人节点",
      accountId: accountBId
    }
  });
  assert.equal(crossAccount.response.status, 404);
  assert.equal(crossAccount.payload.error.code, "NODE_NOT_FOUND");

  const mismatchedWrite = await accountB("/api/me/state", {
    method: "PUT",
    body: {
      accountId: accountAId,
      savedIds: ["cervical"],
      exploration: {version: 1, caseId: "sleep", view: "personal", turns: [], canvas: {}}
    }
  });
  assert.equal(mismatchedWrite.response.status, 409);
  assert.equal(mismatchedWrite.payload.error.code, "ACCOUNT_MISMATCH");
  const accountAState = await accountA("/api/me/state");
  assert.deepEqual(accountAState.payload.savedIds, ["sleep"]);
  assert.equal(accountAState.payload.exploration.turns.length, 3);
});

test("app pages stay frame locked while the same-origin player can be embedded", async () => {
  const page = await fetch(`${baseUrl}/`);
  const pageCsp = page.headers.get("content-security-policy") || "";
  assert.match(pageCsp, /frame-ancestors 'none'/);

  const player = await fetch(`${baseUrl}/assets/motion-lab.html?view=player`);
  assert.equal(player.status, 200);
  const playerCsp = player.headers.get("content-security-policy") || "";
  assert.match(playerCsp, /frame-ancestors 'self'/);
  assert.doesNotMatch(playerCsp, /frame-ancestors 'none'/);
  assert.equal(player.headers.get("x-frame-options"), "SAMEORIGIN");
});

test("admin routes are protected and metrics are available", async () => {
  const normal = client();
  await normal("/api/auth/register", {
    method: "POST",
    body: {
      email: `normal-${Date.now()}@example.com`,
      password: "CorrectPassword123!",
      displayName: "Normal User"
    }
  });
  const forbidden = await normal("/api/admin/metrics");
  assert.equal(forbidden.response.status, 403);
  const deleted = await normal("/api/account", {
    method: "DELETE",
    body: {password: "CorrectPassword123!"}
  });
  assert.equal(deleted.response.status, 200);
  const deletedSession = await normal("/api/auth/session");
  assert.equal(deletedSession.payload.user, null);

  const admin = client();
  const login = await admin("/api/auth/login", {
    method: "POST",
    body: {email: "admin@example.com", password: "AdminPassword123!"}
  });
  assert.equal(login.response.status, 200);
  assert.equal(login.payload.user.role, "admin");
  const metrics = await admin("/api/admin/metrics");
  assert.equal(metrics.response.status, 200);
  assert.ok(metrics.payload.users >= 2);
  assert.ok(metrics.payload.cases >= 3);
  const cases = await admin("/api/admin/cases");
  assert.ok(cases.payload.cases.some(item => item.entry.id === "communication-mock"));
  const cervical = cases.payload.cases.find(item => item.entry.id === "cervical");
  const draftSave = await admin("/api/admin/cases/cervical", {
    method: "PUT",
    body: {entry: cervical.entry, data: cervical.data, publish: false}
  });
  assert.equal(draftSave.response.status, 200);
  const afterDraft = await client()("/api/catalog");
  assert.ok(afterDraft.payload.cases.some(item => item.entry.id === "cervical"));
  const source = cases.payload.cases.find(item => item.entry.id === "communication-mock");
  const entry = structuredClone(source.entry);
  const data = structuredClone(source.data);
  entry.id = "published-test-case";
  entry.payload = "published-test-case.json";
  entry.title = "发布测试案例";
  entry.status = "available";
  data.id = "published-test-case";
  data.title = "发布测试案例";
  const saved = await admin("/api/admin/cases/published-test-case", {
    method: "PUT",
    body: {entry, data, publish: true}
  });
  assert.equal(saved.response.status, 200);
  const publicCatalog = await client()("/api/catalog");
  assert.ok(publicCatalog.payload.cases.some(item => item.entry.id === "published-test-case"));

  const invalid = structuredClone(data);
  invalid.nodes = [];
  const rejected = await admin("/api/admin/cases/invalid-case", {
    method: "PUT",
    body: {
      entry: {...entry, id: "invalid-case", payload: "invalid-case.json"},
      data: {...invalid, id: "invalid-case"},
      publish: true
    }
  });
  assert.equal(rejected.response.status, 422);
});
