import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";

export type Db = ReturnType<typeof openDatabase>;

export function openDatabase(path: string) {
  // better-sqlite3 creates the file but not its parent folder.
  mkdirSync(dirname(path), { recursive: true });
  return drizzle(new Database(path));
}
