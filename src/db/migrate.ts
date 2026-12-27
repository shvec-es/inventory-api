import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import { loadConfig } from "../config.js";
import { openDatabase } from "./client.js";

const { databasePath } = loadConfig(process.env);
const db = openDatabase(databasePath);

migrate(db, { migrationsFolder: "./drizzle" });
db.$client.close();
console.log(`Migrations applied to ${databasePath}`);
