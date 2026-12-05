import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { DatabaseSync } from "node:sqlite";
import { loadConfig } from "../server/config.mjs";

const root = resolve(fileURLToPath(new URL("..", import.meta.url)));
const config = loadConfig();
const databasePath = resolve(root, config.databasePath);
const stamp = new Date().toISOString().replace(/[:.]/g, "-");
const destination = resolve(
  process.env.BACKUP_DIR || resolve(root, "data", "backups"),
  `knowledge-echo-${stamp}.db`
);

if (!existsSync(databasePath)) throw new Error(`Database does not exist: ${databasePath}`);
mkdirSync(dirname(destination), {recursive: true});
const db = new DatabaseSync(databasePath);
const snapshot = Buffer.from(db.serialize());
db.close();
if (snapshot.length < 1024) throw new Error("Database snapshot is unexpectedly small");
writeFileSync(destination, snapshot, {flag: "wx"});
console.log(destination);
