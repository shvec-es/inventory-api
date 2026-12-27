import express from "express";
import request from "supertest";
import { afterEach, expect, it, vi } from "vitest";
import { createApp } from "../src/app.js";
import { openDatabase } from "../src/db/client.js";
import { errorHandler } from "../src/middleware/error-handler.js";

afterEach(() => {
  vi.restoreAllMocks();
});

it("responds 404 in the JSON error format for an unknown route", async () => {
  const db = openDatabase(":memory:");

  const response = await request(createApp({ db })).get("/unknown");

  expect(response.status).toBe(404);
  expect(response.body).toEqual({
    error: { code: "NOT_FOUND", message: "Route not found" },
  });
  db.$client.close();
});

// No skeleton route can crash, so the handler is mounted on a minimal app.
it("responds 500 without internal details and logs them instead", async () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  const failure = new Error("secret detail");
  const app = express();
  app.get("/crash", () => {
    throw failure;
  });
  app.use(errorHandler);

  const response = await request(app).get("/crash");

  expect(response.status).toBe(500);
  expect(response.body).toEqual({
    error: { code: "INTERNAL_ERROR", message: "Internal server error" },
  });
  expect(log).toHaveBeenCalledWith(expect.any(String), failure);
});
