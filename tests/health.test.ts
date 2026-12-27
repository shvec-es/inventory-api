import request from "supertest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app.js";
import { type Db, openDatabase } from "../src/db/client.js";

let db: Db;

beforeEach(() => {
  db = openDatabase(":memory:");
});

afterEach(() => {
  db.$client.close();
  vi.restoreAllMocks();
});

describe("GET /health", () => {
  it("responds 200 when the database answers", async () => {
    const response = await request(createApp({ db, cookieSecure: false })).get(
      "/health",
    );

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ status: "ok" });
  });

  it("responds 503 and logs the cause when the database is unavailable", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    db.$client.close();

    const response = await request(createApp({ db, cookieSecure: false })).get(
      "/health",
    );

    expect(response.status).toBe(503);
    expect(response.body).toEqual({ status: "error" });
    expect(log).toHaveBeenCalledOnce();
  });
});
