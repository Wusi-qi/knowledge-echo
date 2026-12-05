import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import Ajv2020 from "ajv/dist/2020.js";
import addFormats from "ajv-formats";

const parse = value => JSON.parse(value);
const list = value => Array.isArray(value) ? value : [];

export function createContentService(db, config) {
  const schema = JSON.parse(readFileSync(resolve(config.root, "docs/schemas/knowledge-case.schema.json"), "utf8"));
  const templates = JSON.parse(readFileSync(resolve(config.root, "cases/templates.json"), "utf8"));
  const registry = JSON.parse(readFileSync(resolve(config.root, "cases/registry.json"), "utf8"));
  const ajv = new Ajv2020({allErrors: true, strict: false});
  addFormats(ajv);
  const validateSchema = ajv.compile(schema);
  const availableComponents = new Set(
    list(templates.templates).filter(template => template.status === "available").map(template => template.schemaComponent)
  );
  const templateIds = new Set(list(templates.templates).map(template => template.id));

  function semanticErrors(entry, data) {
    const errors = [];
    if (!entry || !data) return ["entry and data are required"];
    if (entry.id !== data.id) errors.push("entry.id must match data.id");
    if (entry.payload !== `${entry.id}.json`) errors.push("entry.payload must match the case ID");
    if (entry.preview !== "product_canvas") errors.push("entry.preview must be product_canvas");
    for (const templateId of list(entry.templateIds)) {
      if (!templateIds.has(templateId)) errors.push(`unknown template ${templateId}`);
    }
    if (data.dataStatus === "published") {
      const answer = data.answer || {};
      try {
        const url = new URL(answer.url);
        if (url.protocol !== "https:" || !["zhihu.com", "www.zhihu.com"].includes(url.hostname) ||
            url.username || url.password || url.port || url.search || url.hash ||
            url.pathname.replace(/\/$/, "") !== `/question/${answer.questionId}/answer/${answer.answerId}`) {
          errors.push("published answer URL does not match questionId and answerId");
        }
      } catch {
        errors.push("published answer requires a valid HTTPS answer URL");
      }
    }
    const nodes = list(data.nodes);
    const ids = new Set(nodes.map(node => node.id));
    if (!ids.has(data.entryNodeId)) errors.push("entryNodeId does not exist");
    if (ids.size !== nodes.length) errors.push("node IDs must be unique");
    const fragments = new Set(list(data.sourceFragments).map(fragment => fragment.id));
    for (const node of nodes) {
      const blocks = list(node.blocks);
      if (!blocks.some(block => block.type === "paragraph")) errors.push(`${node.id}: missing paragraph`);
      for (const block of blocks) {
        for (const ref of list(block.origin?.sourceRefs)) {
          if (!fragments.has(ref)) errors.push(`${node.id}: unknown source fragment ${ref}`);
        }
      }
      const presentation = node.presentation;
      if (presentation && presentation.type !== "article" && !availableComponents.has(presentation.component)) {
        errors.push(`${node.id}: unregistered presentation ${presentation.component}`);
      }
    }
    for (const relation of list(data.relations)) {
      if (!ids.has(relation.from) || !ids.has(relation.to) || relation.from === relation.to) {
        errors.push(`invalid relation ${relation.from} -> ${relation.to}`);
      }
    }
    for (const comment of list(data.comments)) {
      if (!ids.has(comment.nodeId)) errors.push(`comment ${comment.id}: invalid nodeId`);
    }
    for (const question of list(data.recommendedQuestions)) {
      if (!ids.has(question.nodeId)) errors.push(`question: invalid nodeId ${question.nodeId}`);
    }
    return errors;
  }

  function validateBundle(entry, data) {
    const schemaValid = validateSchema(data);
    const errors = schemaValid ? [] : validateSchema.errors.map(error => `${error.instancePath || "/"} ${error.message}`);
    errors.push(...semanticErrors(entry, data));
    return {valid: errors.length === 0, errors};
  }

  function seedCases() {
    const now = Date.now();
    const insert = db.prepare(`
      INSERT OR IGNORE INTO cases (id, entry_json, data_json, public, created_at, updated_at, updated_by, sort_order)
      VALUES (?, ?, ?, ?, ?, ?, NULL, ?)
    `);
    for (const [index, entry] of list(registry.cases).entries()) {
      if (!["available", "internal"].includes(entry.status)) continue;
      try {
        const data = JSON.parse(readFileSync(resolve(config.root, "cases", entry.payload), "utf8"));
        insert.run(
          entry.id,
          JSON.stringify(entry),
          JSON.stringify(data),
          entry.status === "available" ? 1 : 0,
          now,
          now,
          (index + 1) * 10
        );
      } catch {
        // Invalid seed files are reported by the repository validation script.
      }
    }
  }

  function getCase(id, includePrivate = false) {
    const row = db.prepare("SELECT * FROM cases WHERE id = ? AND (? = 1 OR public = 1)").get(id, includePrivate ? 1 : 0);
    if (!row) return null;
    return {entry: parse(row.entry_json), data: parse(row.data_json), public: Boolean(row.public), updatedAt: row.updated_at};
  }

  function listPublicCases() {
    return db.prepare("SELECT entry_json, data_json FROM cases WHERE public = 1 ORDER BY sort_order, updated_at DESC")
      .all()
      .map(row => ({entry: parse(row.entry_json), data: parse(row.data_json)}));
  }

  function listAdminCases() {
    return db.prepare("SELECT * FROM cases ORDER BY updated_at DESC").all().map(row => ({
      entry: parse(row.entry_json),
      data: parse(row.data_json),
      public: Boolean(row.public),
      updatedAt: new Date(row.updated_at).toISOString()
    }));
  }

  function upsertCase(entry, data, publish, userId) {
    const validation = validateBundle(entry, data);
    if (!validation.valid) return validation;
    const now = Date.now();
    const current = db.prepare("SELECT public FROM cases WHERE id = ?").get(entry.id);
    const isPublic = publish || Boolean(current?.public);
    const normalizedEntry = {...entry, status: isPublic ? "available" : "internal"};
    db.prepare(`
      INSERT INTO cases (id, entry_json, data_json, public, created_at, updated_at, updated_by, sort_order)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        entry_json = excluded.entry_json,
        data_json = excluded.data_json,
        public = excluded.public,
        updated_at = excluded.updated_at,
        updated_by = excluded.updated_by
    `).run(
      entry.id,
      JSON.stringify(normalizedEntry),
      JSON.stringify(data),
      isPublic ? 1 : 0,
      now,
      now,
      userId,
      entry.sortOrder || 1000
    );
    return {valid: true, errors: []};
  }

  function setPublished(id, published, userId) {
    const current = db.prepare("SELECT * FROM cases WHERE id = ?").get(id);
    if (!current) return false;
    const entry = parse(current.entry_json);
    const data = parse(current.data_json);
    entry.status = published ? "available" : "internal";
    const validation = validateBundle(entry, data);
    if (!validation.valid) return validation;
    db.prepare("UPDATE cases SET entry_json = ?, public = ?, updated_at = ?, updated_by = ? WHERE id = ?")
      .run(JSON.stringify(entry), published ? 1 : 0, Date.now(), userId, id);
    return true;
  }

  return {
    templates,
    validateBundle,
    seedCases,
    getCase,
    listPublicCases,
    listAdminCases,
    upsertCase,
    setPublished
  };
}
