import type { Express } from "express";
import request from "supertest";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import type { Db } from "../src/db/client.js";
import { createOlena, signIn, signInTaras } from "./sign-in.js";
import { openTestDatabase } from "./test-database.js";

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

function change(
  id: number | string,
  body: string | object,
  cookie = adminCookie,
) {
  return request(app)
    .patch(`/products/${id}`)
    .set("Cookie", cookie)
    .set("Content-Type", "application/json")
    .send(body);
}

function record(id: number, kind: "receipts" | "write-offs", quantity: number) {
  return request(app)
    .post(`/products/${id}/${kind}`)
    .set("Cookie", adminCookie)
    .send({ quantity })
    .expect(201);
}

function list(cookie = adminCookie) {
  return request(app).get("/products").set("Cookie", cookie);
}

function getOne(id: number | string, cookie = adminCookie) {
  return request(app).get(`/products/${id}`).set("Cookie", cookie);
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
      stock: 0,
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
    const tarasCookie = await signInTaras(app, adminCookie);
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

    const response = await list(await signInTaras(app, adminCookie));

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

    const response = await getOne(
      created.body.id,
      await signInTaras(app, adminCookie),
    );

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

describe("PATCH /products/:id", () => {
  it.each([
    [{ name: " Цукор білий " }, { name: "Цукор білий" }],
    [{ sku: " цук-є1 " }, { sku: "ЦУК-Є1" }],
    [{ unit: "pcs" }, { unit: "pcs" }],
    [
      { name: "Сіль", sku: "SALT-1", unit: "l" },
      { name: "Сіль", sku: "SALT-1", unit: "l" },
    ],
  ])("changes only the fields in %j", async (body, changed) => {
    const other = await create({ ...sugar, sku: "OTHER" });
    const created = await create(sugar);

    const response = await change(created.body.id, body);

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ ...created.body, ...changed });
    expect((await getOne(created.body.id)).body).toEqual(response.body);
    expect((await getOne(other.body.id)).body).toEqual(other.body);
  });

  it.each([
    ["SUGAR-1", "sugar-1"],
    ["цук-є1", "ЦУК-Є1"],
  ])(
    "rejects another Product's SKU %j sent as %j, and changes nothing",
    async (taken, sku) => {
      await create({ ...sugar, sku: taken }).expect(201);
      const created = await create({ ...sugar, sku: "SUGAR-2" });

      const response = await change(created.body.id, {
        name: "Сіль",
        sku,
        unit: "l",
      });

      expect(response.status).toBe(409);
      expect(response.body).toEqual({
        error: { code: "SKU_TAKEN", message: expect.any(String) },
      });
      expect((await getOne(created.body.id)).body).toEqual(created.body);
    },
  );

  it("accepts the Product's own SKU in any letter case", async () => {
    const created = await create({ ...sugar, sku: "цук-є1" });

    for (const sku of ["ЦУК-Є1", "цук-є1"]) {
      const response = await change(created.body.id, { sku });

      expect(response.status).toBe(200);
      expect(response.body).toEqual(created.body);
    }
  });

  it("locks the Unit after the first Movement, and changes nothing", async () => {
    const { body: created } = await create(sugar);
    await create({ ...sugar, sku: "OTHER" }).expect(201);
    await record(created.id, "receipts", 2);

    for (const body of [
      { unit: "pcs" },
      { name: "Сіль", sku: "SALT-1", unit: "pcs" },
    ]) {
      const response = await change(created.id, body);

      expect(response.status).toBe(409);
      expect(response.body).toEqual({
        error: { code: "UNIT_LOCKED", message: expect.any(String) },
      });
      expect((await getOne(created.id)).body).toEqual({ ...created, stock: 2 });
    }
  });

  it("keeps the Unit locked when the Stock is back to 0", async () => {
    const { body: created } = await create(sugar);
    await record(created.id, "receipts", 2);
    await record(created.id, "write-offs", 2);

    const response = await change(created.id, { unit: "pcs" });

    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe("UNIT_LOCKED");
  });

  it("does not lock the Unit because of another Product's Movements", async () => {
    const { body: created } = await create(sugar);
    const { body: other } = await create({ ...sugar, sku: "OTHER" });
    await record(other.id, "receipts", 2);

    const response = await change(created.id, { unit: "pcs" });

    expect(response.status).toBe(200);
    expect(response.body.unit).toBe("pcs");
  });

  it("changes the name and the SKU after Movements, without affecting the Stock", async () => {
    const { body: created } = await create(sugar);
    await record(created.id, "receipts", 2.5);

    const changes = { name: "Сіль", sku: "SALT-1", unit: "kg" };
    const response = await change(created.id, changes);

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ ...created, ...changes, stock: 2.5 });
  });

  it("rejects invalid data, and changes nothing", async () => {
    const { body: created } = await create(sugar);
    const invalid = {
      "an empty object": {},
      "a blank name": { name: "  " },
      "a name of 101 characters": { name: "a".repeat(101) },
      "a blank SKU": { sku: "  " },
      "an SKU of 51 characters": { sku: "a".repeat(51) },
      "an unknown Unit": { unit: "box" },
      "a null name": { name: null },
      "an unknown field": { stock: 5 },
      "an invalid field next to a valid one": { name: "Сіль", unit: "box" },
      "an unknown field next to a valid one": { name: "Сіль", stock: 5 },
      "malformed JSON": '{"name":',
    };
    for (const [problem, body] of Object.entries(invalid)) {
      const response = await change(created.id, body);

      expect(response.status, problem).toBe(400);
      expect(response.body, problem).toEqual({
        error: { code: "VALIDATION_ERROR", message: expect.any(String) },
      });
    }
    expect((await getOne(created.id)).body).toEqual(created);
  });

  it("responds 404 to an unknown id", async () => {
    const response = await change(999, { name: "Сіль" });

    expect(response.status).toBe(404);
    expect(response.body).toEqual({
      error: { code: "PRODUCT_NOT_FOUND", message: expect.any(String) },
    });
  });

  it("responds 400 to an invalid id", async () => {
    for (const id of ["abc", "0", "-1", "1.5", "%"]) {
      const response = await change(id, { name: "Сіль" });

      expect(response.status, id).toBe(400);
      expect(response.body.error.code, id).toBe("VALIDATION_ERROR");
    }
  });

  it("checks access before the data", async () => {
    const { body: created } = await create(sugar);
    const tarasCookie = await signInTaras(app, adminCookie);
    for (const id of [created.id, 999, "abc"]) {
      for (const body of [{ name: "Сіль" }, {}, '{"name":']) {
        const anonymous = await change(id, body, "");
        expect(anonymous.status).toBe(401);
        expect(anonymous.body.error.code).toBe("UNAUTHENTICATED");

        const notAdmin = await change(id, body, tarasCookie);
        expect(notAdmin.status).toBe(403);
        expect(notAdmin.body.error.code).toBe("FORBIDDEN");
      }
    }
    expect((await getOne(created.id)).body).toEqual(created);
  });
});
