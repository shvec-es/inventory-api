import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { sql } from "drizzle-orm";
import { afterEach, beforeEach, expect, it } from "vitest";
import { openDatabase } from "../src/db/client.js";

let directory: string;

beforeEach(() => {
  directory = mkdtempSync(join(tmpdir(), "inventory-api-"));
});

afterEach(() => {
  rmSync(directory, { recursive: true, force: true });
});

it("opens a file database and creates its missing parent folder", () => {
  const path = join(directory, "nested", "inventory.db");

  const db = openDatabase(path);

  expect(db.get(sql`SELECT 1 AS value`)).toEqual({ value: 1 });
  expect(existsSync(path)).toBe(true);
  db.$client.close();
});
