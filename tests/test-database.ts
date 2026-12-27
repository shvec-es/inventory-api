import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import { type Db, openDatabase } from "../src/db/client.js";

/** An in-memory database with the real migrations applied. */
export function openTestDatabase(): Db {
  const db = openDatabase(":memory:");
  migrate(db, { migrationsFolder: "./drizzle" });
  return db;
}
