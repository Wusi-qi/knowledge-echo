import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { demoCases } from "../cases/demo-content.mjs";

const rehearsalIds = ["cervical", "photography", "sleep"];

export function createRehearsalCases(root) {
  const store = new Map();

  for (const id of rehearsalIds) {
    let config;
    let demo;
    try {
      config = JSON.parse(readFileSync(resolve(root, `cases/candidate/${id}.json`), "utf8"));
      demo = demoCases[id];
    } catch {
      continue;
    }
    if (!config || !demo) continue;

    const base = config.nodes.filter(node => node.kind !== "extension");
    const ids = new Set(base.map(node => node.id));
    const nodes = base.map(node => {
      const text = demo.nodes[node.id] || {};
      const paras = Array.isArray(text.paras) ? text.paras.filter(para => typeof para === "string" && para.trim()) : [];
      return {
        id: node.id,
        title: node.title,
        kind: node.kind || "explanation",
        description: paras[0] || node.text || "",
        blocks: paras.map(para => ({type: "paragraph", text: para}))
      };
    });
    const relations = [];
    for (const node of base) {
      for (const parent of node.parents || []) {
        if (ids.has(parent) && ids.has(node.id)) relations.push({from: parent, to: node.id, type: "related"});
      }
    }
    const sourceFragments = [];
    for (const [nodeId, entry] of Object.entries(demo.nodes)) {
      if (!ids.has(nodeId) || typeof entry?.note !== "string" || !entry.note.trim()) continue;
      sourceFragments.push({
        id: `note-${nodeId}`,
        kind: "editorial_source",
        quote: entry.note,
        title: demo.source?.title || config.title,
        author: demo.source?.author || "",
        url: demo.source?.url || ""
      });
    }

    store.set(id, {
      id,
      title: demo.title || config.title,
      topic: config.topic,
      dataStatus: "demo",
      entryNodeId: base[0]?.id || null,
      nodes,
      relations,
      sourceFragments
    });
  }

  return {
    get(id) {
      return store.get(id) || null;
    }
  };
}
