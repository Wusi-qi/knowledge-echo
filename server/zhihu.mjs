import { createHash } from "node:crypto";

const searchEndpoint = "https://developer.zhihu.com/api/v1/content/zhihu_search";
const queryMax = 120;
const snippetMax = 240;
const cacheTtl = 10 * 60 * 1000;

const errorCodes = new Map([
  [20001, "ZHIHU_AUTH_INVALID"],
  [30001, "ZHIHU_RATE_LIMITED"],
  [30002, "ZHIHU_QUOTA_EXHAUSTED"],
  [90001, "ZHIHU_UPSTREAM_ERROR"]
]);

function plainText(value) {
  return String(value || "")
    .replace(/<[^>]*>/g, "")
    .replace(/&quot;/g, "\"")
    .replace(/&#0?39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();
}

function fragmentId(item) {
  return `zhihu-${createHash("sha1").update(String(item.ContentID || item.Url || "")).digest("hex").slice(0, 12)}`;
}

export function createZhihuSearch(config = {}) {
  const secret = String(config.accessSecret || "").trim();
  const timeoutMs = Number(config.timeoutMs) > 0 ? Number(config.timeoutMs) : 5000;
  const enabled = Boolean(secret) && config.enabled !== false;
  const cache = new Map();

  async function search(query, count = 6) {
    if (!enabled) return [];
    const normalized = String(query || "").replace(/\s+/g, " ").trim().slice(0, queryMax);
    if (!normalized) return [];
    const key = `${count}:${normalized}`;
    const cached = cache.get(key);
    if (cached && Date.now() - cached.at < cacheTtl) return cached.fragments;
    const params = new URLSearchParams({Query: normalized, Count: String(count)});
    let payload;
    try {
      const response = await fetch(`${searchEndpoint}?${params}`, {
        headers: {
          Authorization: `Bearer ${secret}`,
          "X-Request-Timestamp": String(Math.floor(Date.now() / 1000)),
          "Content-Type": "application/json"
        },
        signal: AbortSignal.timeout(timeoutMs)
      });
      payload = await response.json().catch(() => null);
      if (!response.ok) {
        const error = new Error("zhihu search request failed");
        error.code = `ZHIHU_HTTP_${response.status}`;
        throw error;
      }
    } catch (error) {
      if (error.name === "TimeoutError" || error.name === "AbortError") {
        const timeout = new Error("zhihu search timed out");
        timeout.code = "ZHIHU_TIMEOUT";
        throw timeout;
      }
      throw error;
    }
    if (!payload || payload.Code !== 0) {
      const error = new Error("zhihu search returned an error");
      error.code = errorCodes.get(payload?.Code) || "ZHIHU_UPSTREAM_ERROR";
      throw error;
    }
    const items = Array.isArray(payload.Data?.Items) ? payload.Data.Items : [];
    const seen = new Set();
    const fragments = [];
    for (const item of items) {
      const text = plainText(item.ContentText);
      const title = plainText(item.Title);
      const url = typeof item.Url === "string" ? item.Url.trim() : "";
      const id = fragmentId(item);
      if (!text || !title || !url || seen.has(id)) continue;
      seen.add(id);
      fragments.push({
        id,
        kind: "editorial_source",
        quote: text.slice(0, snippetMax),
        title,
        author: plainText(item.AuthorName),
        url
      });
    }
    if (cache.size >= 40) cache.clear();
    cache.set(key, {at: Date.now(), fragments});
    return fragments;
  }

  return {search, enabled};
}
