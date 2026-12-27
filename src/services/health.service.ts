import { sql } from "drizzle-orm";
import type { Db } from "../db/client.js";

export function isDatabaseHealthy(db: Db): boolean {
  try {
    db.get(sql`SELECT 1`);
    return true;
  } catch (error) {
    console.error("Database health check failed:", error);
    return false;
  }
}
