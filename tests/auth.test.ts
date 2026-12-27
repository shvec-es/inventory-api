import { createHash } from "node:crypto";
import type { Express } from "express";
import request from "supertest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app.js";
import type { Db } from "../src/db/client.js";
import { sessions } from "../src/db/schema.js";
import { createAdmin } from "../src/services/employee.service.js";
import { createOlena, olena, signIn } from "./sign-in.js";
import { openTestDatabase } from "./test-database.js";

const credentials = { email: olena.email, password: olena.password };
const SEVEN_DAYS = 604_800_000;

let db: Db;
let app: Express;

beforeEach(async () => {
  db = openTestDatabase();
  app = createApp({ db, cookieSecure: false });
  await createOlena(db);
});

afterEach(() => {
  db.$client.close();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("POST /auth/login", () => {
  it("returns the Employee without the password hash", async () => {
    const response = await request(app).post("/auth/login").send(credentials);

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      id: expect.any(Number),
      name: "Olena Koval",
      email: "olena@example.com",
      isAdmin: true,
      isActive: true,
      createdAt: expect.stringMatching(/^\d{4}-\d\d-\d\dT[\d:.]+Z$/),
    });
  });

  it("ignores the letter case of the email and spaces around it", async () => {
    await request(app)
      .post("/auth/login")
      .send({ ...credentials, email: " OLENA@Example.com " })
      .expect(200);
  });

  it("sets a session cookie that lasts seven days", async () => {
    const response = await request(app).post("/auth/login").send(credentials);

    const cookies = response.get("Set-Cookie") ?? [];
    expect(cookies).toHaveLength(1);
    const [, ...attributes] = cookies[0]?.split("; ") ?? [];
    expect(attributes).toEqual(
      expect.arrayContaining([
        "HttpOnly",
        "SameSite=Lax",
        "Path=/",
        "Max-Age=604800",
      ]),
    );
    expect(attributes).not.toContain("Secure");
  });

  it("marks the cookie as Secure when configured", async () => {
    const response = await request(createApp({ db, cookieSecure: true }))
      .post("/auth/login")
      .send(credentials);

    expect(response.get("Set-Cookie")?.[0]?.split("; ")).toContain("Secure");
  });

  // Not visible over HTTP, so read the database directly.
  it("stores the SHA-256 hash of the token, never the token", async () => {
    const cookie = await signIn(app);

    const token = cookie.slice(cookie.indexOf("=") + 1);
    const rows = db.select().from(sessions).all();
    expect(rows).toHaveLength(1);
    expect(JSON.stringify(rows)).not.toContain(token);
    expect(rows[0]?.tokenHash).toBe(
      createHash("sha256").update(token).digest("hex"),
    );
  });

  it("answers an unknown email and a wrong password identically", async () => {
    const unknownEmail = await request(app)
      .post("/auth/login")
      .send({ ...credentials, email: "nobody@example.com" });
    const wrongPassword = await request(app)
      .post("/auth/login")
      .send({ ...credentials, password: "short" });

    for (const response of [unknownEmail, wrongPassword]) {
      expect(response.status).toBe(401);
      expect(response.body).toEqual({
        error: {
          code: "INVALID_CREDENTIALS",
          message: "Wrong email or password",
        },
      });
      expect(response.get("Set-Cookie")).toBeUndefined();
    }
  });

  // Without a hash, an unknown email answers many times faster. The fastest of
  // several attempts is compared, so a slow moment does not fail the test.
  it("spends the time of a password hash on an unknown email too", async () => {
    async function fastestLogin(email: string): Promise<number> {
      const times: number[] = [];
      for (let attempt = 0; attempt < 3; attempt++) {
        const start = performance.now();
        await request(app)
          .post("/auth/login")
          .send({ email, password: "wrong password" })
          .expect(401);
        times.push(performance.now() - start);
      }
      return Math.min(...times);
    }

    const wrongPassword = await fastestLogin(olena.email);
    const unknownEmail = await fastestLogin("nobody@example.com");

    expect(unknownEmail).toBeGreaterThan(wrongPassword / 2);
  });

  it.each([
    ["a missing password", { email: olena.email }],
    ["a missing email", { password: olena.password }],
    ["an invalid email", { ...credentials, email: "not-an-email" }],
    ["a password that is not a string", { ...credentials, password: 123 }],
    ["an unknown field", { ...credentials, remember: true }],
    ["a body that is not an object", [credentials]],
  ])("rejects %s", async (_case, body) => {
    const response = await request(app).post("/auth/login").send(body);

    expect(response.status).toBe(400);
    expect(response.body).toEqual({
      error: { code: "VALIDATION_ERROR", message: expect.any(String) },
    });
  });

  it.each([
    ["malformed JSON", { "Content-Type": "application/json" }, '{"email":'],
    [
      "a body that is not compressed as declared",
      { "Content-Type": "application/json", "Content-Encoding": "gzip" },
      JSON.stringify(credentials),
    ],
    ["a missing body", {}, undefined],
    [
      "a body that is not JSON",
      { "Content-Type": "text/plain" },
      JSON.stringify(credentials),
    ],
  ])("rejects %s without logging it", async (_case, headers, body) => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});

    const response = await request(app)
      .post("/auth/login")
      .set(headers)
      .send(body);

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe("VALIDATION_ERROR");
    expect(log).not.toHaveBeenCalled();
  });
});

describe("sessions after a login", () => {
  it("deletes the session that came with the request and keeps the others", async () => {
    const phone = await signIn(app);
    const oldComputer = await signIn(app);

    const response = await request(app)
      .post("/auth/login")
      .set("Cookie", oldComputer)
      .send(credentials)
      .expect(200);

    const newComputer = response.get("Set-Cookie")?.[0]?.split(";")[0] ?? "";
    await request(app).get("/auth/me").set("Cookie", oldComputer).expect(401);
    await request(app).get("/auth/me").set("Cookie", newComputer).expect(200);
    await request(app).get("/auth/me").set("Cookie", phone).expect(200);
  });

  it.each([
    ["wrong credentials", { ...credentials, password: "wrong password" }, 401],
    ["an invalid body", { email: olena.email }, 400],
  ])("keeps the session that came with %s", async (_case, body, status) => {
    const cookie = await signIn(app);

    await request(app)
      .post("/auth/login")
      .set("Cookie", cookie)
      .send(body)
      .expect(status);

    await request(app).get("/auth/me").set("Cookie", cookie).expect(200);
  });

  // Not visible over HTTP, so read the database directly.
  it("deletes the expired sessions of all Employees and no others", async () => {
    const start = Date.parse("2026-03-01T10:00:00Z");
    const taras = {
      ...olena,
      name: "Taras Bondar",
      email: "taras@example.com",
    };
    await createAdmin(db, taras);
    const signInAt = async (time: number, email: string) => {
      vi.setSystemTime(time);
      await request(app)
        .post("/auth/login")
        .send({ email, password: olena.password })
        .expect(200);
    };
    vi.useFakeTimers({ toFake: ["Date"], now: start });
    await signInAt(start, olena.email);
    await signInAt(start, taras.email);
    await signInAt(start + 1, olena.email);
    await signInAt(start + 1, taras.email);

    // The first two sessions expire at exactly this moment.
    await signInAt(start + SEVEN_DAYS, olena.email);

    const expiryTimes = db
      .select()
      .from(sessions)
      .all()
      .map((session) => session.expiresAt.getTime() - start);
    expect(expiryTimes.sort((a, b) => a - b)).toEqual([
      SEVEN_DAYS + 1,
      SEVEN_DAYS + 1,
      2 * SEVEN_DAYS,
    ]);
  });
});

describe("GET /auth/me", () => {
  it("returns the signed-in Employee", async () => {
    const login = await request(app).post("/auth/login").send(credentials);
    const cookie = login.get("Set-Cookie")?.[0]?.split(";")[0] ?? "";

    const response = await request(app).get("/auth/me").set("Cookie", cookie);

    expect(response.status).toBe(200);
    expect(response.body).toEqual(login.body);
    expect(response.body).toMatchObject({ email: "olena@example.com" });
  });

  it("finds the session among other cookies", async () => {
    const cookie = await signIn(app);

    await request(app)
      .get("/auth/me")
      .set("Cookie", `theme=dark; ${cookie}; my_session=other`)
      .expect(200);
  });
});

describe("POST /auth/logout", () => {
  it("ends the session, even when the old token is sent again", async () => {
    const cookie = await signIn(app);

    const response = await request(app)
      .post("/auth/logout")
      .set("Cookie", cookie);

    expect(response.status).toBe(204);
    expect(response.text).toBe("");
    const replayed = await request(app).get("/auth/me").set("Cookie", cookie);
    expect(replayed.status).toBe(401);
    expect(replayed.body.error.code).toBe("UNAUTHENTICATED");
  });

  // Not visible over HTTP, so read the database directly.
  it("deletes the session from the database", async () => {
    const cookie = await signIn(app);

    await request(app).post("/auth/logout").set("Cookie", cookie).expect(204);

    expect(db.select().from(sessions).all()).toEqual([]);
  });

  it.each([false, true])(
    "clears the cookie with the attributes it was set with (Secure: %s)",
    async (cookieSecure) => {
      const configuredApp = createApp({ db, cookieSecure });
      const cookie = await signIn(configuredApp);

      const response = await request(configuredApp)
        .post("/auth/logout")
        .set("Cookie", cookie);

      const cookies = response.get("Set-Cookie") ?? [];
      expect(cookies).toHaveLength(1);
      const [value, ...attributes] = cookies[0]?.split("; ") ?? [];
      expect(value).toBe("session=");
      expect(attributes.sort()).toEqual(
        [
          "Expires=Thu, 01 Jan 1970 00:00:00 GMT",
          "HttpOnly",
          "Path=/",
          "SameSite=Lax",
          ...(cookieSecure ? ["Secure"] : []),
        ].sort(),
      );
    },
  );

  it("keeps other sessions of the Employee", async () => {
    const phone = await signIn(app);
    const computer = await signIn(app);

    await request(app).post("/auth/logout").set("Cookie", phone).expect(204);

    await request(app).get("/auth/me").set("Cookie", computer).expect(200);
  });

  it("responds 401 without a session", async () => {
    const response = await request(app).post("/auth/logout");

    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe("UNAUTHENTICATED");
  });
});

describe("a session", () => {
  const LOGIN_TIME = Date.parse("2026-03-01T10:00:00Z");

  it("works until seven days after login, even when used in between", async () => {
    vi.useFakeTimers({ toFake: ["Date"], now: LOGIN_TIME });
    const cookie = await signIn(app);
    const getMe = () => request(app).get("/auth/me").set("Cookie", cookie);

    vi.setSystemTime(LOGIN_TIME + SEVEN_DAYS / 2);
    await getMe().expect(200);
    vi.setSystemTime(LOGIN_TIME + SEVEN_DAYS - 1);
    await getMe().expect(200);
    vi.setSystemTime(LOGIN_TIME + SEVEN_DAYS);
    const expired = await getMe();

    expect(expired.status).toBe(401);
    expect(expired.body.error.code).toBe("UNAUTHENTICATED");
  });

  it("stops working when its row is deleted", async () => {
    const cookie = await signIn(app);
    await request(app).get("/auth/me").set("Cookie", cookie).expect(200);

    db.delete(sessions).run();

    await request(app).get("/auth/me").set("Cookie", cookie).expect(401);
  });

  it("works at the same time as other sessions of the Employee", async () => {
    const phone = await signIn(app);
    const computer = await signIn(app);

    expect(phone).not.toBe(computer);
    await request(app).get("/auth/me").set("Cookie", phone).expect(200);
    await request(app).get("/auth/me").set("Cookie", computer).expect(200);
  });
});

describe("a protected route", () => {
  it.each([
    ["no cookie", {}],
    ["an unknown token", { Cookie: "session=unknown" }],
    ["an empty token", { Cookie: "session=" }],
  ])("responds 401 with %s", async (_case, headers) => {
    const response = await request(app).get("/auth/me").set(headers);

    expect(response.status).toBe(401);
    expect(response.body).toEqual({
      error: { code: "UNAUTHENTICATED", message: "Log in to continue" },
    });
  });

  it("responds 401 without a session even when the body is malformed", async () => {
    await request(app)
      .get("/auth/me")
      .set("Content-Type", "application/json")
      .send('{"broken":')
      .expect(401);
  });
});
