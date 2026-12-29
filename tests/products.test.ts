import type { Express } from "express";
import request from "supertest";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import type { Db } from "../src/db/client.js";
import { createOlena, signIn } from "./sign-in.js";
import { openTestDatabase } from "./test-database.js";

const taras = {
  name: "Taras Bondar",
  email: "taras@example.com",
  password: "another long password",
};

const sugar = { name: "Цукор", sku: "SUGAR-1", unit: "kg" };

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

function create(body: string | object, cookie = adminCookie) {
  return request(app)
    .post("/products")
    .set("Cookie", cookie)
    .set("Content-Type", "application/json")
    .send(body);
}

function list(cookie = adminCookie) {
  return request(app).get("/products").set("Cookie", cookie);
}

function getOne(id: number | string, cookie = adminCookie) {
  return request(app).get(`/products/${id}`).set("Cookie", cookie);
}

/** Registers Taras, who is not an Admin, and returns their `Cookie` header. */
async function signInTaras(): Promise<string> {
  await request(app)
    .post("/employees")
    .set("Cookie", adminCookie)
    .send(taras)
    .expect(201);
  return signIn(app, taras);
}

describe("POST /products", () => {
  it("creates a Product", async () => {
    const response = await create(sugar);

    expect(response.status).toBe(201);
    expect(response.body).toEqual({
      id: expect.any(Number),
      name: "Цукор",
      sku: "SUGAR-1",
      unit: "kg",
      createdAt: expect.stringMatching(/^\d{4}-\d\d-\d\dT[\d:.]+Z$/),
    });
  });

  it("trims the name and the SKU, and converts the SKU to upper case", async () => {
    const response = await create({
      ...sugar,
      name: "  Цукор ",
      sku: " цук-1a ",
    });

    expect(response.status).toBe(201);
    expect(response.body).toMatchObject({ name: "Цукор", sku: "ЦУК-1A" });
  });

  it.each([
    ["SUGAR-1", "sugar-1"],
    ["цук-є1", "ЦУК-Є1"],
  ])("rejects the SKU of %j when it is sent as %j", async (taken, sku) => {
    await create({ ...sugar, sku: taken }).expect(201);

    const response = await create({ ...sugar, name: "Сіль", sku });

    expect(response.status).toBe(409);
    expect(response.body).toEqual({
      error: { code: "SKU_TAKEN", message: expect.any(String) },
    });
  });

  it("lets two Products have the same name", async () => {
    await create(sugar).expect(201);

    await create({ ...sugar, sku: "SUGAR-2" }).expect(201);
  });

  it("accepts every Unit and the longest name and SKU", async () => {
    for (const unit of ["pcs", "kg", "l", "m"]) {
      const response = await create({
        name: "a".repeat(100),
        sku: unit.padEnd(50, "x"),
        unit,
      });

      expect(response.status).toBe(201);
      expect(response.body.unit).toBe(unit);
    }
  });

  it("rejects invalid data", async () => {
    const invalid = {
      "a blank name": { ...sugar, name: "  " },
      "a name of 101 characters": { ...sugar, name: "a".repeat(101) },
      "a blank SKU": { ...sugar, sku: "  " },
      "an SKU of 51 characters": { ...sugar, sku: "a".repeat(51) },
      "an unknown Unit": { ...sugar, unit: "box" },
      "a missing name": { sku: sugar.sku, unit: sugar.unit },
      "a missing SKU": { name: sugar.name, unit: sugar.unit },
      "a missing Unit": { name: sugar.name, sku: sugar.sku },
      "an unknown field": { ...sugar, stock: 5 },
      "malformed JSON": '{"name":',
    };
    for (const [problem, body] of Object.entries(invalid)) {
      const response = await create(body);

      expect(response.status, problem).toBe(400);
      expect(response.body, problem).toEqual({
        error: { code: "VALIDATION_ERROR", message: expect.any(String) },
      });
    }
  });

  it("checks access before the data", async () => {
    const tarasCookie = await signInTaras();
    for (const body of [sugar, { name: "" }, '{"name":']) {
      const anonymous = await create(body, "");
      expect(anonymous.status).toBe(401);
      expect(anonymous.body.error.code).toBe("UNAUTHENTICATED");

      const notAdmin = await create(body, tarasCookie);
      expect(notAdmin.status).toBe(403);
      expect(notAdmin.body.error.code).toBe("FORBIDDEN");
    }
  });
});

describe("GET /products", () => {
  it("returns an empty array when there are no Products", async () => {
    const response = await list();

    expect(response.status).toBe(200);
    expect(response.body).toEqual([]);
  });

  it("returns all Products to any Employee, in Ukrainian alphabetical order", async () => {
    const names = ["Яблука", "Їжа", "цукор", "Євроболт", "Ґудзики", "Борошно"];
    const created = new Map<string, unknown>();
    for (const [index, name] of names.entries()) {
      const { body } = await create({ ...sugar, name, sku: `${index}` });
      created.set(name, body);
    }

    const response = await list(await signInTaras());

    expect(response.status).toBe(200);
    expect(response.body).toEqual(
      ["Борошно", "Ґудзики", "Євроболт", "Їжа", "цукор", "Яблука"].map((name) =>
        created.get(name),
      ),
    );
  });

  it("responds 401 without a session", async () => {
    const response = await list("");

    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe("UNAUTHENTICATED");
  });
});

describe("GET /products/:id", () => {
  it("returns the Product to any Employee", async () => {
    await create({ ...sugar, sku: "OTHER" }).expect(201);
    const created = await create(sugar);

    const response = await getOne(created.body.id, await signInTaras());

    expect(response.status).toBe(200);
    expect(response.body).toEqual(created.body);
  });

  it("responds 404 to an unknown id", async () => {
    const response = await getOne(999);

    expect(response.status).toBe(404);
    expect(response.body).toEqual({
      error: { code: "PRODUCT_NOT_FOUND", message: expect.any(String) },
    });
  });

  it("responds 400 to an invalid id", async () => {
    for (const id of ["abc", "0", "-1", "1.5", "%"]) {
      const response = await getOne(id);

      expect(response.status, id).toBe(400);
      expect(response.body.error.code, id).toBe("VALIDATION_ERROR");
    }
  });

  it("responds 401 without a session", async () => {
    const response = await getOne(1, "");

    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe("UNAUTHENTICATED");
  });
});
