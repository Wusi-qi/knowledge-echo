import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, extname, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(fileURLToPath(new URL("..", import.meta.url)));
const failures = [];
const counts = { files: 0, json: 0, cases: 0, nodes: 0, assets: 0, links: 0 };
const jsonCache = new Map();
const check = (condition, message) => {
  if (!condition) failures.push(message);
};
const validId = value => typeof value === "string" && /^[a-z][a-z0-9_-]{0,63}$/.test(value);
const readJson = path => {
  const absolute = resolve(path);
  if (jsonCache.has(absolute)) return jsonCache.get(absolute);
  try {
    const value = JSON.parse(readFileSync(absolute, "utf8"));
    jsonCache.set(absolute, value);
    counts.json += 1;
    return value;
  } catch (error) {
    failures.push(`${relative(root, absolute)}: invalid JSON (${error.message})`);
    jsonCache.set(absolute, null);
    return null;
  }
};
const walkFiles = (dir, result = []) => {
  for (const entry of readdirSync(dir, {withFileTypes: true})) {
    if ([".git", ".playwright-cli", "node_modules"].includes(entry.name)) continue;
    const path = resolve(dir, entry.name);
    if (entry.isDirectory()) walkFiles(path, result);
    else result.push(path);
  }
  return result;
};
const safeFile = ref => {
  const clean = ref.split(/[?#]/, 1)[0];
  return clean && !clean.startsWith("/") && !clean.split("/").includes("..");
};
const unique = values => new Set(values).size === values.length;

for (const required of [
  "index.html",
  "case-lab.html",
  "account.html",
  "admin.html",
  "privacy.html",
  "terms.html",
  "portal.css",
  "app.js",
  "account.js",
  "admin.js",
  "favicon.svg",
  "robots.txt",
  "Dockerfile",
  "docker-compose.yml",
  ".env.example",
  "cases/registry.json",
  "cases/templates.json",
  "docs/schemas/knowledge-case.schema.json",
  "assets/catalog.json",
  "assets/scene-lab/default-config.json",
  "assets/motion-lab.html",
  "server/index.mjs",
  "server/app.mjs",
  "server/migrations/001_init.sql",
  "server/migrations/002_case_order.sql"
]) {
  check(existsSync(resolve(root, required)), `missing required file: ${required}`);
}

const allFiles = walkFiles(root);
for (const file of allFiles.filter(file => extname(file) === ".json")) readJson(file);

const registry = readJson(resolve(root, "cases/registry.json"));
const templateRegistry = readJson(resolve(root, "cases/templates.json"));
const catalog = readJson(resolve(root, "assets/catalog.json"));
const productAssets = readJson(resolve(root, "assets/scene-lab/product-assets.json"));
const defaultConfig = readJson(resolve(root, "assets/scene-lab/default-config.json"));

const templates = templateRegistry?.templates || [];
const templatesById = new Map(templates.map(template => [template.id, template]));
const templatesByComponent = new Map(templates.filter(template => template.schemaComponent).map(template => [template.schemaComponent, template]));
check(unique(templates.map(template => template.id)), "template IDs must be unique");

const cases = registry?.cases || [];
check(unique(cases.map(entry => entry.id)), "case IDs must be unique");
for (const entry of cases) {
  check(validId(entry.id), `invalid case ID: ${entry.id}`);
  check(Array.isArray(entry.templateIds), `${entry.id}: templateIds must be an array`);
  for (const templateId of entry.templateIds || []) {
    check(templatesById.has(templateId), `${entry.id}: unknown template ${templateId}`);
  }
  if (!["available", "internal"].includes(entry.status)) continue;
  counts.cases += 1;
  check(entry.payload === `${entry.id}.json`, `${entry.id}: payload must match case ID`);
  check(entry.preview === "product_canvas", `${entry.id}: unsupported preview ${entry.preview}`);
  const payloadPath = resolve(root, "cases", entry.payload || "");
  check(existsSync(payloadPath), `${entry.id}: missing payload ${entry.payload}`);
  if (!existsSync(payloadPath)) continue;
  const data = readJson(payloadPath);
  if (!data) continue;
  check(data.schemaVersion === "1.0.0", `${entry.id}: schemaVersion must be 1.0.0`);
  check(data.id === entry.id, `${entry.id}: payload ID mismatch`);
  check(["demo", "published"].includes(data.dataStatus), `${entry.id}: invalid dataStatus`);
  check(Array.isArray(data.nodes) && data.nodes.length > 0, `${entry.id}: nodes must not be empty`);
  const nodeIds = new Set((data.nodes || []).map(node => node.id));
  counts.nodes += nodeIds.size;
  check(unique([...nodeIds]), `${entry.id}: node IDs must be unique`);
  check(nodeIds.has(data.entryNodeId), `${entry.id}: entryNodeId is invalid`);
  const fragmentIds = new Set((data.sourceFragments || []).map(fragment => fragment.id));
  check(unique([...fragmentIds]), `${entry.id}: source fragment IDs must be unique`);
  const commentIds = new Set((data.comments || []).map(comment => comment.id));
  check(unique([...commentIds]), `${entry.id}: comment IDs must be unique`);

  for (const node of data.nodes || []) {
    check(validId(node.id), `${entry.id}: invalid node ID ${node.id}`);
    const blocks = node.blocks || [];
    check(blocks.some(block => block.type === "paragraph"), `${entry.id}/${node.id}: missing readable paragraph`);
    for (const block of blocks) {
      for (const ref of block.origin?.sourceRefs || []) {
        check(fragmentIds.has(ref), `${entry.id}/${node.id}: unknown source fragment ${ref}`);
      }
    }
    const presentation = node.presentation;
    if (!presentation || presentation.type === "article") continue;
    const template = templatesByComponent.get(presentation.component);
    check(!!template, `${entry.id}/${node.id}: unregistered presentation ${presentation.component}`);
    check(template?.status === "available", `${entry.id}/${node.id}: presentation is not available`);
    if (presentation.config?.mode !== undefined) {
      check(typeof presentation.config.mode === "string", `${entry.id}/${node.id}: presentation mode must be a string`);
    }
  }

  for (const relation of data.relations || []) {
    check(nodeIds.has(relation.from), `${entry.id}: relation source ${relation.from} is invalid`);
    check(nodeIds.has(relation.to), `${entry.id}: relation target ${relation.to} is invalid`);
    check(relation.from !== relation.to, `${entry.id}: self relation ${relation.from}`);
  }
  for (const comment of data.comments || []) {
    check(nodeIds.has(comment.nodeId), `${entry.id}: comment ${comment.id} targets an invalid node`);
  }
  for (const question of data.recommendedQuestions || []) {
    check(nodeIds.has(question.nodeId), `${entry.id}: question targets an invalid node`);
  }
}

const assets = catalog?.assets || [];
const assetsById = new Map(assets.map(asset => [asset.id, asset]));
counts.assets = assets.length;
check(unique(assets.map(asset => asset.id)), "asset IDs must be unique");
for (const asset of assets) {
  if (!asset.path) continue;
  check(safeFile(asset.path), `${asset.id}: unsafe asset path`);
  const file = resolve(root, "assets", asset.path);
  check(existsSync(file) && statSync(file).isFile(), `${asset.id}: missing asset file ${asset.path}`);
  if (asset.bytes !== undefined && existsSync(file)) {
    check(statSync(file).size === asset.bytes, `${asset.id}: byte count does not match catalog`);
  }
  if (asset.sha256 && existsSync(file)) {
    const actual = createHash("sha256").update(readFileSync(file)).digest("hex");
    check(actual === asset.sha256, `${asset.id}: SHA-256 does not match catalog`);
  }
}

for (const [assetId, asset] of Object.entries(productAssets?.assets || {})) {
  check(assetsById.has(assetId), `product asset ${assetId} is missing from catalog`);
  check(safeFile(asset.path), `${assetId}: unsafe web asset path`);
  const file = resolve(root, "assets", asset.path || "");
  check(existsSync(file), `${assetId}: missing web asset ${asset.path}`);
  if (asset.bytes !== undefined && existsSync(file)) {
    check(statSync(file).size === asset.bytes, `${assetId}: web asset byte count mismatch`);
  }
  if (asset.sha256 && existsSync(file)) {
    const actual = createHash("sha256").update(readFileSync(file)).digest("hex");
    check(actual === asset.sha256, `${assetId}: web asset SHA-256 mismatch`);
  }
}

const configuredAssets = defaultConfig?.assets || [];
check(configuredAssets.length === 8, "default 3D scene must configure eight assets");
check(unique(configuredAssets.map(asset => asset.id)), "default 3D scene asset IDs must be unique");
for (const asset of configuredAssets) {
  check(assetsById.has(asset.id), `3D scene references unknown asset ${asset.id}`);
}

for (const file of allFiles.filter(file => extname(file) === ".html")) {
  const rel = relative(root, file);
  const html = readFileSync(file, "utf8");
  counts.files += 1;
  for (const match of html.matchAll(/\b(?:src|href)="([^"]+)"/g)) {
    const ref = match[1];
    if (/^(?:https?:|data:|#|mailto:|javascript:)/i.test(ref)) continue;
    const clean = ref.split(/[?#]/, 1)[0];
    if (!clean) continue;
    const target = resolve(dirname(file), clean);
    check(target === root || target.startsWith(root + sep), `${rel}: reference escapes repository ${ref}`);
    check(existsSync(target), `${rel}: missing local reference ${ref}`);
    counts.links += 1;
  }
}

const home = readFileSync(resolve(root, "index.html"), "utf8");
check(home.includes('rel="icon" href="./favicon.svg"'), "home page must reference the SVG favicon");
check(home.includes('id="workbench" role="main"'), "home workspace must expose a main landmark");
check(home.includes('<h1 class="focus-heading" id="wQuestion"'), "home workspace must contain its primary H1");

if (failures.length) {
  console.error(`Validation failed with ${failures.length} issue(s):`);
  for (const failure of failures) console.error(`- ${failure}`);
  process.exitCode = 1;
} else {
  console.log(
    `Validated ${counts.cases} cases, ${counts.nodes} nodes, ${counts.assets} assets, ` +
    `${counts.json} JSON files, ${counts.links} local links.`
  );
}
