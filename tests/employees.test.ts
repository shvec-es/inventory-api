import { scryptSync } from "node:crypto";
import { eq } from "drizzle-orm";
import type { Express } from "express";
import request from "supertest";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import type { Db } from "../src/db/client.js";
import { employees, sessions } from "../src/db/schema.js";
import { createAdmin } from "../src/services/employee.service.js";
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

function deactivate(id: number | string, cookie = adminCookie) {
  return request(app).post(`/employees/${id}/deactivate`).set("Cookie", cookie);
}

function activate(id: number | string, cookie = adminCookie) {
  return request(app).post(`/employees/${id}/activate`).set("Cookie", cookie);
}

const newPassword = "a brand new password";

function setPassword(
  id: number | string,
  body: string | object = { password: newPassword },
  cookie = adminCookie,
) {
  return request(app)
    .put(`/employees/${id}/password`)
    .set("Cookie", cookie)
    .set("Content-Type", "application/json")
    .send(body);
}

function getMe(cookie: string) {
  return request(app).get("/auth/me").set("Cookie", cookie);
}

/** Registers Taras and returns his `id`. */
async function registerTaras(): Promise<number> {
  const response = await register(taras).expect(201);
  return response.body.id;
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
    await deactivate(await registerTaras()).expect(204);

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
    await deactivate(registered.body.id).expect(204);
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

describe("POST /employees/:id/deactivate", () => {
  it("ends all sessions of the Employee and nobody else's", async () => {
    const id = await registerTaras();
    const phone = await signIn(app, taras);
    const computer = await signIn(app, taras);

    const response = await deactivate(id);

    expect(response.status).toBe(204);
    expect(response.text).toBe("");
    for (const cookie of [phone, computer]) {
      const me = await getMe(cookie);
      expect(me.status).toBe(401);
      expect(me.body.error.code).toBe("UNAUTHENTICATED");
    }
    await getMe(adminCookie).expect(200);
    // Not visible over HTTP, so read the database directly.
    expect(
      db.select().from(sessions).where(eq(sessions.employeeId, id)).all(),
    ).toEqual([]);
  });

  it("responds 204 when the Employee is already inactive", async () => {
    const id = await registerTaras();
    await deactivate(id).expect(204);

    await deactivate(id).expect(204);
  });

  it("makes login answer the same as for a wrong password", async () => {
    const id = await registerTaras();
    const logIn = (password: string) =>
      request(app).post("/auth/login").send({ email: taras.email, password });
    const wrongPassword = await logIn("wrong password");
    await deactivate(id).expect(204);

    const deactivated = await logIn(taras.password);

    expect(deactivated.status).toBe(401);
    expect(deactivated.body.error.code).toBe("INVALID_CREDENTIALS");
    expect(deactivated.body).toEqual(wrongPassword.body);
    expect(deactivated.get("Set-Cookie")).toBeUndefined();
  });

  it("stops a login that is in progress", async () => {
    const id = await registerTaras();
    // The password check takes much longer than the deactivation.
    const login = request(app)
      .post("/auth/login")
      .send({ email: taras.email, password: taras.password })
      .then((response) => response);

    await deactivate(id).expect(204);

    const response = await login;
    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe("INVALID_CREDENTIALS");
    expect(response.get("Set-Cookie")).toBeUndefined();
  });

  it("blocks an inactive Employee even when a session row still exists", async () => {
    const id = await registerTaras();
    const cookie = await signIn(app, taras);

    // The route also deletes the sessions, so change the database directly.
    db.update(employees)
      .set({ isActive: false })
      .where(eq(employees.id, id))
      .run();

    const me = await getMe(cookie);
    expect(me.status).toBe(401);
    expect(me.body.error.code).toBe("UNAUTHENTICATED");
  });
});

describe("deactivation between Admins", () => {
  it("lets an Admin deactivate another Admin", async () => {
    const { id } = await createAdmin(db, taras);
    const cookie = await signIn(app, taras);

    await deactivate(id).expect(204);

    await list(cookie).expect(401);
  });

  it("does not let an Admin deactivate themselves", async () => {
    const me = await getMe(adminCookie);

    const response = await deactivate(me.body.id);

    expect(response.status).toBe(409);
    expect(response.body).toEqual({
      error: { code: "CANNOT_DEACTIVATE_SELF", message: expect.any(String) },
    });
    const after = await getMe(adminCookie);
    expect(after.status).toBe(200);
    expect(after.body.isActive).toBe(true);
  });
});

describe("POST /employees/:id/activate", () => {
  it("lets the Employee log in with the previous password, without restoring sessions", async () => {
    const id = await registerTaras();
    const oldCookie = await signIn(app, taras);
    await deactivate(id).expect(204);

    const response = await activate(id);

    expect(response.status).toBe(204);
    expect(response.text).toBe("");
    await getMe(oldCookie).expect(401);
    const me = await getMe(await signIn(app, taras));
    expect(me.body).toMatchObject({ id, isActive: true });
  });

  it("responds 204 and keeps sessions when the Employee is already active", async () => {
    const id = await registerTaras();
    const cookie = await signIn(app, taras);

    await activate(id).expect(204);

    await getMe(cookie).expect(200);
  });
});

describe("PUT /employees/:id/password", () => {
  it("replaces the password", async () => {
    const id = await registerTaras();

    const response = await setPassword(id);

    expect(response.status).toBe(204);
    expect(response.text).toBe("");
    await signIn(app, { ...taras, password: newPassword });
    const oldPassword = await request(app)
      .post("/auth/login")
      .send({ email: taras.email, password: taras.password });
    expect(oldPassword.status).toBe(401);
    expect(oldPassword.body.error.code).toBe("INVALID_CREDENTIALS");
  });

  it("ends all sessions of the Employee and nobody else's", async () => {
    const id = await registerTaras();
    const phone = await signIn(app, taras);
    const computer = await signIn(app, taras);

    await setPassword(id).expect(204);

    await getMe(phone).expect(401);
    await getMe(computer).expect(401);
    await getMe(adminCookie).expect(200);
  });

  it("lets an Admin set another Admin's password", async () => {
    const { id } = await createAdmin(db, taras);

    await setPassword(id).expect(204);

    await signIn(app, { ...taras, password: newPassword });
  });

  it("lets an Admin set their own password, which ends their session", async () => {
    const me = await getMe(adminCookie);

    await setPassword(me.body.id).expect(204);

    await getMe(adminCookie).expect(401);
    await signIn(app, { ...olena, password: newPassword });
  });

  it("keeps a deactivated Employee inactive", async () => {
    const id = await registerTaras();
    await deactivate(id).expect(204);

    await setPassword(id).expect(204);

    const logIn = () =>
      request(app)
        .post("/auth/login")
        .send({ email: taras.email, password: newPassword });
    await logIn().expect(401);
    await activate(id).expect(204);
    await logIn().expect(200);
  });

  it("stops a login with the old password that is in progress", async () => {
    const id = await registerTaras();
    // Four times the usual cost, so that checking the old password takes much
    // longer than hashing the new one.
    const cost = { N: 16384, r: 8, p: 20 };
    const salt = Buffer.alloc(16);
    const key = scryptSync(taras.password, salt, 64, cost);
    const passwordHash = `scrypt$${cost.N}$${cost.r}$${cost.p}$${salt.toString("base64")}$${key.toString("base64")}`;
    db.update(employees)
      .set({ passwordHash })
      .where(eq(employees.id, id))
      .run();
    // The slow hash is valid: without the change, the login succeeds.
    await signIn(app, taras);
    const login = request(app)
      .post("/auth/login")
      .send({ email: taras.email, password: taras.password })
      .then((response) => response);

    await setPassword(id).expect(204);

    const response = await login;
    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe("INVALID_CREDENTIALS");
    expect(response.get("Set-Cookie")).toBeUndefined();
  });

  it.each([12, 128])("accepts a password of %i characters", async (length) => {
    const id = await registerTaras();

    await setPassword(id, { password: "a".repeat(length) }).expect(204);
  });

  it.each([
    ["a password of 11 characters", { password: "a".repeat(11) }],
    ["a password of 129 characters", { password: "a".repeat(129) }],
    ["a missing password", {}],
    ["an unknown field", { password: newPassword, isAdmin: true }],
    ["malformed JSON", '{"password":'],
  ])(
    "rejects %s and keeps the old password and sessions",
    async (_case, body) => {
      const id = await registerTaras();
      const cookie = await signIn(app, taras);

      const response = await setPassword(id, body);

      expect(response.status).toBe(400);
      expect(response.body).toEqual({
        error: { code: "VALIDATION_ERROR", message: expect.any(String) },
      });
      await getMe(cookie).expect(200);
      await signIn(app, taras);
    },
  );

  it.each([
    ["invalid data", { password: "" }],
    ["malformed JSON", '{"password":'],
  ])("checks access before %s", async (_case, body) => {
    const id = await registerTaras();

    await setPassword(id, body, "").expect(401);
    await setPassword(id, body, await signIn(app, taras)).expect(403);
  });
});

describe.each([
  ["POST /employees/:id/deactivate", deactivate],
  ["POST /employees/:id/activate", activate],
  [
    "PUT /employees/:id/password",
    (id: string | number, cookie?: string) =>
      setPassword(id, undefined, cookie),
  ],
])("the id and access checks of %s", (_name, send) => {
  it("responds 404 to an unknown id", async () => {
    const response = await send(999);

    expect(response.status).toBe(404);
    expect(response.body).toEqual({
      error: { code: "EMPLOYEE_NOT_FOUND", message: expect.any(String) },
    });
  });

  it.each([
    "abc",
    "0",
    "-1",
    "1.5",
    "1e0",
    "0x1",
    "%201",
    "99999999999999999999",
    "%",
  ])("responds 400 to the invalid id %j", async (id) => {
    const response = await send(id);

    expect(response.status).toBe(400);
    expect(response.body).toEqual({
      error: { code: "VALIDATION_ERROR", message: expect.any(String) },
    });
  });

  it.each(["1", "abc"])(
    "responds 401 without a session to the id %j",
    async (id) => {
      const response = await send(id, "");

      expect(response.status).toBe(401);
      expect(response.body.error.code).toBe("UNAUTHENTICATED");
    },
  );

  it.each(["1", "999", "abc"])(
    "responds 403 to the id %j for an Employee who is not an Admin",
    async (id) => {
      await registerTaras();

      const response = await send(id, await signIn(app, taras));

      expect(response.status).toBe(403);
      expect(response.body.error.code).toBe("FORBIDDEN");
      await getMe(adminCookie).expect(200);
    },
  );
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
