import { mkdirSync, readdirSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";

const serverRoot = resolve(fileURLToPath(new URL(".", import.meta.url)));
const migrationsRoot = resolve(serverRoot, "migrations");

export function openDatabase(path) {
  if (path !== ":memory:") mkdirSync(dirname(path), {recursive: true});
  const db = new DatabaseSync(path);
  db.exec("PRAGMA foreign_keys = ON");
  db.exec("PRAGMA busy_timeout = 5000");
  if (path !== ":memory:") db.exec("PRAGMA journal_mode = WAL");
  return db;
}

export function migrateDatabase(db) {
  const current = Number(db.prepare("PRAGMA user_version").get().user_version);
  const migrations = readdirSync(migrationsRoot)
    .filter(name => /^\d+_.+\.sql$/.test(name))
    .sort();
  for (const name of migrations) {
    const version = Number(name.split("_", 1)[0]);
    if (version <= current) continue;
    const sql = readFileSync(resolve(migrationsRoot, name), "utf8");
    db.exec("BEGIN IMMEDIATE");
    try {
      db.exec(sql);
      db.exec(`PRAGMA user_version = ${version}`);
      db.exec("COMMIT");
    } catch (error) {
      db.exec("ROLLBACK");
      throw error;
    }
  }
}
