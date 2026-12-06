(() => {
  const state = {
    user: null,
    config: null,
    queued: null,
    queueTimer: 0,
    queuePromise: null,
    queueResolve: null
  };
  const mutation = method => !["GET", "HEAD"].includes(String(method || "GET").toUpperCase());
  const accountScope = user => user?.id ? `user-${user.id}` : "guest";

  function storageScope() {
    return accountScope(state.user);
  }

  function storageKey(name) {
    return `knowledgeEcho.${storageScope()}.${name}.v1`;
  }

  async function request(path, options = {}) {
    const headers = new Headers(options.headers || {});
    const method = options.method || "GET";
    if (mutation(method)) headers.set("X-Knowledge-Echo", "1");
    if (options.body !== undefined && !(options.body instanceof FormData)) {
      headers.set("Content-Type", "application/json");
    }
    const response = await fetch(path, {
      credentials: "same-origin",
      ...options,
      method,
      headers,
      body: options.body !== undefined && !(options.body instanceof FormData)
        ? JSON.stringify(options.body)
        : options.body
    });
    const text = await response.text();
    let payload = null;
    try {
      payload = text ? JSON.parse(text) : null;
    } catch {
      payload = {raw: text};
    }
    if (!response.ok) {
      const error = new Error(payload?.error?.message || `请求失败 (${response.status})`);
      error.status = response.status;
      error.code = payload?.error?.code || "REQUEST_FAILED";
      error.details = payload?.error?.details;
      throw error;
    }
    return payload;
  }

  async function refreshSession() {
    try {
      const payload = await request("/api/auth/session");
      if (state.user?.id !== payload.user?.id) {
        state.queued = null;
        clearTimeout(state.queueTimer);
        state.queueTimer = 0;
        state.queueResolve?.();
        state.queueResolve = null;
      }
      state.user = payload.user;
      window.dispatchEvent(new CustomEvent("knowledge-echo:auth", {detail: {user: state.user}}));
      return state.user;
    } catch {
      state.user = null;
      return null;
    }
  }

  async function initialize() {
    const [configResult] = await Promise.allSettled([
      request("/api/config"),
      refreshSession()
    ]);
    state.config = configResult.status === "fulfilled" ? configResult.value : null;
  }

  async function loadState() {
    if (!state.user) return {savedIds: [], exploration: null};
    return request("/api/me/state");
  }

  async function flushState() {
    if (!state.user || !state.queued || state.queued.accountId !== state.user.id) return null;
    clearTimeout(state.queueTimer);
    state.queueTimer = 0;
    const {accountId, payload} = state.queued;
    state.queued = null;
    const promise = saveState(payload, accountId);
    state.queuePromise = promise;
    try {
      return await promise;
    } finally {
      state.queuePromise = null;
      const resolve = state.queueResolve;
      state.queueResolve = null;
      resolve?.();
    }
  }

  function queueState(payload) {
    if (!state.user) return Promise.resolve(null);
    state.queued = {accountId: state.user.id, payload};
    clearTimeout(state.queueTimer);
    state.queueResolve?.();
    state.queueResolve = null;
    state.queueTimer = window.setTimeout(() => {
      flushState().catch(() => {});
    }, 600);
    return new Promise(resolve => {
      state.queueResolve = resolve;
    });
  }

  async function saveState(payload, expectedUserId = state.user?.id) {
    if (!expectedUserId || expectedUserId !== state.user?.id) return null;
    return request("/api/me/state", {
      method: "PUT",
      body: {...payload, accountId: expectedUserId}
    });
  }

  async function login(credentials) {
    const result = await request("/api/auth/login", {method: "POST", body: credentials});
    state.user = result.user;
    window.dispatchEvent(new CustomEvent("knowledge-echo:auth", {detail: {user: state.user}}));
    return result;
  }

  async function register(data) {
    const result = await request("/api/auth/register", {method: "POST", body: data});
    if (result.user && !result.verificationRequired) {
      state.user = result.user;
      window.dispatchEvent(new CustomEvent("knowledge-echo:auth", {detail: {user: state.user}}));
    }
    return result;
  }

  async function logout() {
    await flushState().catch(() => {});
    await request("/api/auth/logout", {method: "POST"});
    state.user = null;
    state.queued = null;
    window.dispatchEvent(new CustomEvent("knowledge-echo:auth", {detail: {user: null}}));
  }

  async function verifyEmail(token) {
    const result = await request("/api/auth/verify-email", {method: "POST", body: {token}});
    state.user = result.user;
    window.dispatchEvent(new CustomEvent("knowledge-echo:auth", {detail: {user: state.user}}));
    return result;
  }

  async function resetPassword(token, password) {
    const result = await request("/api/auth/reset-password", {method: "POST", body: {token, password}});
    state.user = result.user;
    window.dispatchEvent(new CustomEvent("knowledge-echo:auth", {detail: {user: state.user}}));
    return result;
  }

  const ready = initialize();

  window.KnowledgeEchoAPI = {
    ready,
    request,
    refreshSession,
    loadState,
    saveState,
    queueState,
    flushState,
    login,
    register,
    logout,
    verifyEmail,
    resetPassword,
    explore: data => request("/api/ai/explore", {
      method: "POST",
      body: {...data, accountId: state.user?.id || null}
    }),
    rehearsalExplore: data => request("/api/ai/rehearsal", {
      method: "POST",
      body: {...data, accountId: state.user?.id || null}
    }),
    storageKey,
    storageScope,
    get user() { return state.user; },
    get config() { return state.config; },
    get authenticated() { return Boolean(state.user); }
  };

  window.addEventListener("pagehide", () => {
    if (state.queued) flushState().catch(() => {});
  });
})();
