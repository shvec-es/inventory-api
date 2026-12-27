import express from "express";
import request from "supertest";
import { afterEach, expect, it, vi } from "vitest";
import { createApp } from "../src/app.js";
import { errorHandler } from "../src/middleware/error-handler.js";
import { jsonBody } from "../src/middleware/json-body.js";
import { createOlena, signIn } from "./sign-in.js";
import { openTestDatabase } from "./test-database.js";

afterEach(() => {
  vi.restoreAllMocks();
});

it("responds 404 in the JSON error format for an unknown route with a session", async () => {
  const db = openTestDatabase();
  const app = createApp({ db, cookieSecure: false });
  await createOlena(db);
  const cookie = await signIn(app);

  const response = await request(app).get("/unknown").set("Cookie", cookie);

  expect(response.status).toBe(404);
  expect(response.body).toEqual({
    error: { code: "NOT_FOUND", message: "Route not found" },
  });
  db.$client.close();
});

it("responds 401 for an unknown route without a session", async () => {
  const db = openTestDatabase();

  const response = await request(createApp({ db, cookieSecure: false })).get(
    "/unknown",
  );

  expect(response.status).toBe(401);
  expect(response.body.error.code).toBe("UNAUTHENTICATED");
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

it("responds 500 when the server itself fails to read a request body", async () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  const app = express();
  // The parser needs raw bytes, so this is a mistake in the server, not in the
  // request.
  app.use((req, _res, next) => {
    req.setEncoding("utf8");
    next();
  });
  app.post("/", jsonBody);
  app.use(errorHandler);

  const response = await request(app).post("/").send({ name: "Olena" });

  expect(response.status).toBe(500);
  expect(response.body.error.code).toBe("INTERNAL_ERROR");
  expect(log).toHaveBeenCalledOnce();
});
