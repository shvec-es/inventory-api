import { eq } from "drizzle-orm";
import type { Express } from "express";
import request from "supertest";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import type { Db } from "../src/db/client.js";
import { employees } from "../src/db/schema.js";
import { createOlena, olena, signIn } from "./sign-in.js";
import { openTestDatabase } from "./test-database.js";

const taras = {
  name: "Taras Bondar",
  email: "taras@example.com",
  password: "another long password",
};

let db: Db;
let app: Express;
let adminCookie: string;

beforeEach(async () => {
  db = openTestDatabase();
  app = createApp({ db, cookieSecure: false });
  await createOlena(db);
  adminCookie = await signIn(app);
});

afterEach(() => {
  db.$client.close();
});

function register(body: string | object, cookie = adminCookie) {
  return request(app)
    .post("/employees")
    .set("Cookie", cookie)
    .set("Content-Type", "application/json")
    .send(body);
}

function list(cookie = adminCookie) {
  return request(app).get("/employees").set("Cookie", cookie);
}

// No route deactivates an Employee yet, so change the database directly.
function deactivateTaras() {
  db.update(employees)
    .set({ isActive: false })
    .where(eq(employees.email, taras.email))
    .run();
}

describe("POST /employees", () => {
  it("registers an active Employee who is not an Admin and can log in", async () => {
    const response = await register(taras);

    expect(response.status).toBe(201);
    expect(response.body).toEqual({
      id: expect.any(Number),
      name: "Taras Bondar",
      email: "taras@example.com",
      isAdmin: false,
      isActive: true,
      createdAt: expect.stringMatching(/^\d{4}-\d\d-\d\dT[\d:.]+Z$/),
    });
    const me = await request(app)
      .get("/auth/me")
      .set("Cookie", await signIn(app, taras));
    expect(me.body).toEqual(response.body);
  });

  it("trims the name, and trims and lowercases the email", async () => {
    const response = await register({
      ...taras,
      name: "  Taras Bondar ",
      email: " Taras@Example.COM ",
    });

    expect(response.status).toBe(201);
    expect(response.body).toMatchObject({
      name: "Taras Bondar",
      email: "taras@example.com",
    });
  });

  it("rejects a taken email in any letter case", async () => {
    const response = await register({ ...taras, email: "OLENA@example.com" });

    expect(response.status).toBe(409);
    expect(response.body).toEqual({
      error: { code: "EMAIL_TAKEN", message: expect.any(String) },
    });
    // The Employee who has the email is unchanged.
    await signIn(app, olena);
  });

  it("accepts only one of two simultaneous registrations with one email", async () => {
    const responses = await Promise.all([register(taras), register(taras)]);

    expect(responses.map(({ status }) => status).sort()).toEqual([201, 409]);
    const rejected = responses.find(({ status }) => status === 409);
    expect(rejected?.body.error.code).toBe("EMAIL_TAKEN");
    const { body } = await list();
    expect(
      body.filter(({ email }: { email: string }) => email === taras.email),
    ).toHaveLength(1);
  });

  it("rejects the email of a deactivated Employee", async () => {
    await register(taras);
    deactivateTaras();

    const response = await register(taras);

    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe("EMAIL_TAKEN");
  });

  it.each([12, 128])("accepts a password of %i characters", async (length) => {
    await register({ ...taras, password: "a".repeat(length) }).expect(201);
  });

  it.each([
    ["a password of 11 characters", { ...taras, password: "a".repeat(11) }],
    ["a password of 129 characters", { ...taras, password: "a".repeat(129) }],
    ["a blank name", { ...taras, name: "  " }],
    ["a name of 101 characters", { ...taras, name: "a".repeat(101) }],
    ["an invalid email", { ...taras, email: "not-an-email" }],
    ["a missing field", { name: taras.name, email: taras.email }],
    ["an unknown field", { ...taras, phone: "123" }],
    ["isAdmin set to true", { ...taras, isAdmin: true }],
    ["isAdmin set to false", { ...taras, isAdmin: false }],
    ["malformed JSON", '{"name":'],
  ])("rejects %s", async (_case, body) => {
    const response = await register(body);

    expect(response.status).toBe(400);
    expect(response.body).toEqual({
      error: { code: "VALIDATION_ERROR", message: expect.any(String) },
    });
  });
});

describe("GET /employees", () => {
  it("returns all Employees, including deactivated ones, without password hashes", async () => {
    const registered = await register(taras);
    deactivateTaras();
    const admin = await request(app).get("/auth/me").set("Cookie", adminCookie);

    const response = await list();

    expect(response.status).toBe(200);
    expect(response.body).toEqual([
      admin.body,
      { ...registered.body, isActive: false },
    ]);
  });

  it("sorts by name in Ukrainian alphabetical order, ignoring letter case", async () => {
    const names = ["Юрій", "Ірина", "андрій", "Євген", "Ґалина", "Богдан"];
    for (const [index, name] of names.entries()) {
      await register({ ...taras, name, email: `${index}@example.com` });
    }

    const response = await list();

    expect(
      response.body.map((employee: { name: string }) => employee.name),
    ).toEqual([
      "андрій",
      "Богдан",
      "Ґалина",
      "Євген",
      "Ірина",
      "Юрій",
      "Olena Koval",
    ]);
  });
});

describe("access to Employee management", () => {
  const bodies = [
    ["valid data", taras],
    ["invalid data", { name: "" }],
    ["malformed JSON", '{"name":'],
  ] as const;

  it.each(bodies)(
    "responds 401 to a registration with %s without a session",
    async (_case, body) => {
      const response = await register(body, "");

      expect(response.status).toBe(401);
      expect(response.body.error.code).toBe("UNAUTHENTICATED");
    },
  );

  it.each(bodies)(
    "responds 403 to a registration with %s by an Employee who is not an Admin",
    async (_case, body) => {
      await register(taras);
      const cookie = await signIn(app, taras);

      const response = await register(body, cookie);

      expect(response.status).toBe(403);
      expect(response.body).toEqual({
        error: { code: "FORBIDDEN", message: expect.any(String) },
      });
    },
  );

  it("responds 401 to a list request without a session", async () => {
    const response = await list("");

    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe("UNAUTHENTICATED");
  });

  it("responds 403 to a list request by an Employee who is not an Admin", async () => {
    await register(taras);

    const response = await list(await signIn(app, taras));

    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe("FORBIDDEN");
  });
});
