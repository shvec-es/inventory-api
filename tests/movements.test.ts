import type { Express } from "express";
import request from "supertest";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import type { Db } from "../src/db/client.js";
import { createOlena, signIn, signInTaras } from "./sign-in.js";
import { openTestDatabase } from "./test-database.js";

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

/** Creates a Product, whose SKU is its Unit, and returns its `id`. */
async function createProduct(unit = "kg"): Promise<number> {
  const response = await request(app)
    .post("/products")
    .set("Cookie", adminCookie)
    .send({ name: "Цукор", sku: unit, unit })
    .expect(201);
  return response.body.id;
}

function receive(
  id: number | string,
  body: string | object,
  cookie = adminCookie,
) {
  return request(app)
    .post(`/products/${id}/receipts`)
    .set("Cookie", cookie)
    .set("Content-Type", "application/json")
    .send(body);
}

function writeOff(
  id: number | string,
  body: string | object,
  cookie = adminCookie,
) {
  return request(app)
    .post(`/products/${id}/write-offs`)
    .set("Cookie", cookie)
    .set("Content-Type", "application/json")
    .send(body);
}

function history(id: number | string, query = "", cookie = adminCookie) {
  return request(app)
    .get(`/products/${id}/movements${query}`)
    .set("Cookie", cookie);
}

/** Returns the Stock, after checking that the list and `GET /products/:id` agree. */
async function getStock(id: number): Promise<number> {
  const list = await request(app)
    .get("/products")
    .set("Cookie", adminCookie)
    .expect(200);
  const one = await request(app)
    .get(`/products/${id}`)
    .set("Cookie", adminCookie)
    .expect(200);
  expect(list.body).toContainEqual(one.body);
  return one.body.stock;
}

describe("POST /products/:id/receipts", () => {
  it("records a Receipt by any Employee and adds it to the Stock", async () => {
    const id = await createProduct();
    const tarasCookie = await signInTaras(app, adminCookie);
    const me = await request(app).get("/auth/me").set("Cookie", tarasCookie);
    const before = Date.now();

    const response = await receive(
      id,
      { quantity: 12.5, comment: "  From the supplier " },
      tarasCookie,
    );

    expect(response.status).toBe(201);
    expect(response.body).toEqual({
      id: expect.any(Number),
      type: "receipt",
      quantity: 12.5,
      comment: "From the supplier",
      createdAt: expect.stringMatching(/^\d{4}-\d\d-\d\dT[\d:.]+Z$/),
      employee: { id: me.body.id, name: "Taras Bondar" },
    });
    const createdAt = Date.parse(response.body.createdAt);
    expect(createdAt).toBeGreaterThanOrEqual(before);
    expect(createdAt).toBeLessThanOrEqual(Date.now());
    expect(await getStock(id)).toBe(12.5);
  });

  it("returns null for a missing comment and accepts one of 500 characters", async () => {
    const id = await createProduct();

    const without = await receive(id, { quantity: 1 });
    const longest = await receive(id, {
      quantity: 1,
      comment: ` ${"a".repeat(500)} `,
    });

    expect(without.status).toBe(201);
    expect(without.body.comment).toBeNull();
    expect(longest.status).toBe(201);
    expect(longest.body.comment).toBe("a".repeat(500));
  });

  it("adds fractional quantities exactly, for each Product separately", async () => {
    const kg = await createProduct("kg");
    const l = await createProduct("l");

    await receive(kg, { quantity: 0.1 }).expect(201);
    await receive(l, { quantity: 5 }).expect(201);
    await receive(kg, { quantity: 0.2 }).expect(201);

    expect(await getStock(kg)).toBe(0.3);
    expect(await getStock(l)).toBe(5);
  });

  it.each([0.001, 1.005, 999_999.999, 1_000_000])(
    "accepts the quantity %d",
    async (quantity) => {
      const id = await createProduct();

      const response = await receive(id, { quantity });

      expect(response.status).toBe(201);
      expect(response.body.quantity).toBe(quantity);
      expect(await getStock(id)).toBe(quantity);
    },
  );

  it("rejects invalid data and records nothing", async () => {
    const id = await createProduct();
    const invalid = {
      "a quantity of 0": { quantity: 0 },
      "a negative quantity": { quantity: -1 },
      "a quantity above the maximum": { quantity: 1_000_000.001 },
      "a quantity with 4 decimal places": { quantity: 1.0005 },
      "a quantity below 0.001": { quantity: 0.0001 },
      "a quantity that is a string": { quantity: "1" },
      "a quantity that is null": { quantity: null },
      "a missing quantity": { comment: "No quantity" },
      "a blank comment": { quantity: 1, comment: "  " },
      "a comment of 501 characters": { quantity: 1, comment: "a".repeat(501) },
      "an Employee in the body": { quantity: 1, employee: { id: 1 } },
      "an Employee's id in the body": { quantity: 1, employeeId: 1 },
      "a time in the body": {
        quantity: 1,
        createdAt: "2026-01-01T00:00:00.000Z",
      },
      "malformed JSON": '{"quantity":',
    };
    for (const [problem, body] of Object.entries(invalid)) {
      const response = await receive(id, body);

      expect.soft(response.status, problem).toBe(400);
      expect.soft(response.body, problem).toEqual({
        error: { code: "VALIDATION_ERROR", message: expect.any(String) },
      });
    }
    expect(await getStock(id)).toBe(0);
  });

  it("rejects a fractional quantity for pcs and accepts a whole one", async () => {
    const id = await createProduct("pcs");

    const response = await receive(id, { quantity: 1.5 });
    await receive(id, { quantity: 2 }).expect(201);

    expect(response.status).toBe(400);
    expect(response.body).toEqual({
      error: { code: "VALIDATION_ERROR", message: expect.any(String) },
    });
    expect(await getStock(id)).toBe(2);
  });

  it.each(["kg", "l", "m"])(
    "accepts a fractional quantity for %s",
    async (unit) => {
      const id = await createProduct(unit);

      await receive(id, { quantity: 1.5 }).expect(201);

      expect(await getStock(id)).toBe(1.5);
    },
  );

  it("responds 404 to an unknown Product", async () => {
    const response = await receive(999, { quantity: 1 });

    expect(response.status).toBe(404);
    expect(response.body).toEqual({
      error: { code: "PRODUCT_NOT_FOUND", message: expect.any(String) },
    });
  });

  it("responds 400 to an invalid id", async () => {
    for (const id of ["abc", "0", "-1", "1.5", "%"]) {
      const response = await receive(id, { quantity: 1 });

      expect(response.status, id).toBe(400);
      expect(response.body.error.code, id).toBe("VALIDATION_ERROR");
    }
  });

  it("responds 401 without a session, before it checks the data", async () => {
    const id = await createProduct();
    for (const body of [{ quantity: 1 }, '{"quantity":']) {
      const response = await receive(id, body, "");

      expect(response.status).toBe(401);
      expect(response.body.error.code).toBe("UNAUTHENTICATED");
    }
    expect(await getStock(id)).toBe(0);
  });
});

describe("POST /products/:id/write-offs", () => {
  it("records a Write-off by any Employee and takes it from the Stock", async () => {
    const id = await createProduct();
    await receive(id, { quantity: 12.5 }).expect(201);
    const tarasCookie = await signInTaras(app, adminCookie);
    const me = await request(app).get("/auth/me").set("Cookie", tarasCookie);
    const before = Date.now();

    const response = await writeOff(
      id,
      { quantity: 1.5, comment: "  Damaged packaging " },
      tarasCookie,
    );

    expect(response.status).toBe(201);
    expect(response.body).toEqual({
      id: expect.any(Number),
      type: "write-off",
      quantity: 1.5,
      comment: "Damaged packaging",
      createdAt: expect.stringMatching(/^\d{4}-\d\d-\d\dT[\d:.]+Z$/),
      employee: { id: me.body.id, name: "Taras Bondar" },
    });
    const createdAt = Date.parse(response.body.createdAt);
    expect(createdAt).toBeGreaterThanOrEqual(before);
    expect(createdAt).toBeLessThanOrEqual(Date.now());
    expect(await getStock(id)).toBe(11);
  });

  it("writes off exactly the whole Stock after fractional Receipts", async () => {
    const id = await createProduct();
    await receive(id, { quantity: 0.1 }).expect(201);
    await receive(id, { quantity: 0.2 }).expect(201);

    await writeOff(id, { quantity: 0.3 }).expect(201);

    expect(await getStock(id)).toBe(0);
  });

  it("rejects a Write-off larger than the Stock and records nothing", async () => {
    const id = await createProduct();
    await receive(id, { quantity: 12.5 }).expect(201);

    const response = await writeOff(id, { quantity: 12.501 });

    expect(response.status).toBe(409);
    expect(response.body).toEqual({
      error: {
        code: "INSUFFICIENT_STOCK",
        message: expect.stringContaining("12.5 kg"),
      },
    });
    expect(await getStock(id)).toBe(12.5);
  });

  it("rejects a Write-off of a Product without Movements, whatever the Stock of others", async () => {
    const other = await createProduct("l");
    await receive(other, { quantity: 5 }).expect(201);
    const id = await createProduct("kg");

    const response = await writeOff(id, { quantity: 0.001 });

    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe("INSUFFICIENT_STOCK");
    expect(response.body.error.message).toContain("0 kg");
    expect(await getStock(id)).toBe(0);
  });

  it("accepts only one of two simultaneous Write-offs that exceed the Stock together", async () => {
    const id = await createProduct();
    await receive(id, { quantity: 10 }).expect(201);

    const responses = await Promise.all([
      writeOff(id, { quantity: 6 }),
      writeOff(id, { quantity: 6 }),
    ]);

    expect(responses.map(({ status }) => status).sort()).toEqual([201, 409]);
    expect(await getStock(id)).toBe(4);
  });

  it("applies the rules for the data of a Receipt", async () => {
    const id = await createProduct("pcs");
    await receive(id, { quantity: 10 }).expect(201);
    const invalid = {
      "a quantity of 0": { quantity: 0 },
      "a negative quantity": { quantity: -1 },
      "a quantity above the maximum": { quantity: 1_000_001 },
      "a quantity with 4 decimal places": { quantity: 1.0005 },
      "a quantity that is a string": { quantity: "1" },
      "a fractional quantity for pcs": { quantity: 1.5 },
      "a fractional quantity for pcs above the Stock": { quantity: 10.5 },
      "a blank comment": { quantity: 1, comment: "  " },
      "a comment of 501 characters": { quantity: 1, comment: "a".repeat(501) },
      "an Employee in the body": { quantity: 1, employee: { id: 1 } },
      "a time in the body": {
        quantity: 1,
        createdAt: "2026-01-01T00:00:00.000Z",
      },
    };
    for (const [problem, body] of Object.entries(invalid)) {
      const response = await writeOff(id, body);

      expect.soft(response.status, problem).toBe(400);
      expect.soft(response.body, problem).toEqual({
        error: { code: "VALIDATION_ERROR", message: expect.any(String) },
      });
    }
    expect(await getStock(id)).toBe(10);

    const withoutComment = await writeOff(id, { quantity: 1 });
    expect(withoutComment.status).toBe(201);
    expect(withoutComment.body.comment).toBeNull();
  });

  it("responds 404 to an unknown Product and 400 to an invalid id", async () => {
    const unknown = await writeOff(999, { quantity: 1 });
    expect(unknown.status).toBe(404);
    expect(unknown.body.error.code).toBe("PRODUCT_NOT_FOUND");

    for (const id of ["abc", "0", "-1", "1.5", "%"]) {
      const response = await writeOff(id, { quantity: 1 });

      expect(response.status, id).toBe(400);
      expect(response.body.error.code, id).toBe("VALIDATION_ERROR");
    }
  });

  it("responds 401 without a session, before it checks the data", async () => {
    const id = await createProduct();
    await receive(id, { quantity: 1 }).expect(201);
    for (const body of [{ quantity: 1 }, '{"quantity":']) {
      const response = await writeOff(id, body, "");

      expect(response.status).toBe(401);
      expect(response.body.error.code).toBe("UNAUTHENTICATED");
    }
    expect(await getStock(id)).toBe(1);
  });
});

describe("GET /products/:id/movements", () => {
  it("returns the Product's Movements to any Employee, newest first, as they were recorded", async () => {
    const id = await createProduct("kg");
    const other = await createProduct("l");
    const tarasCookie = await signInTaras(app, adminCookie);
    const first = await receive(id, { quantity: 12.5, comment: "Supplier" });
    await receive(other, { quantity: 5 }).expect(201);
    const second = await writeOff(id, { quantity: 1.005 }, tarasCookie);
    await writeOff(id, { quantity: 100 }).expect(409);
    const third = await receive(id, { quantity: 0.001 });

    const response = await history(id, "", tarasCookie);

    expect(response.status).toBe(200);
    expect(response.body).toEqual([third.body, second.body, first.body]);
    expect(response.body[1].employee.name).toBe("Taras Bondar");
    expect(response.text).not.toContain("@example.com");
  });

  it("returns an empty array for a Product without Movements", async () => {
    const response = await history(await createProduct());

    expect(response.status).toBe(200);
    expect(response.body).toEqual([]);
  });

  it("keeps the Employee who recorded a Movement after they are deactivated", async () => {
    const id = await createProduct();
    const tarasCookie = await signInTaras(app, adminCookie);
    const recorded = await receive(id, { quantity: 1 }, tarasCookie);
    const { employee } = recorded.body;
    await request(app)
      .post(`/employees/${employee.id}/deactivate`)
      .set("Cookie", adminCookie)
      .expect(204);

    const response = await history(id);

    expect(response.body).toEqual([recorded.body]);
    expect(employee).toEqual({ id: expect.any(Number), name: "Taras Bondar" });
  });

  it("returns every Movement exactly once when `before` is followed page by page", async () => {
    const id = await createProduct("kg");
    const other = await createProduct("l");
    const recorded: number[] = [];
    for (let index = 0; index < 5; index++) {
      const { body } = await receive(id, { quantity: 1 }).expect(201);
      recorded.unshift(body.id);
      await receive(other, { quantity: 1 }).expect(201);
    }

    const pages: number[][] = [];
    let query = "?limit=2";
    do {
      const { body } = await history(id, query).expect(200);
      pages.push(body.map((movement: { id: number }) => movement.id));
      query = `?limit=2&before=${pages.at(-1)?.at(-1)}`;
    } while (pages.at(-1)?.length && pages.length < 10);

    expect(pages.map((page) => page.length)).toEqual([2, 2, 1, 0]);
    expect(pages.flat()).toEqual(recorded);
  });

  it("returns 50 Movements by default and up to 200 on request", async () => {
    const id = await createProduct();
    for (let index = 0; index < 201; index++) {
      await receive(id, { quantity: 1 }).expect(201);
    }

    expect((await history(id)).body).toHaveLength(50);
    expect((await history(id, "?limit=1")).body).toHaveLength(1);
    expect((await history(id, "?limit=200")).body).toHaveLength(200);
  });

  it("rejects an invalid query", async () => {
    const id = await createProduct();
    for (const query of [
      "?limit=0",
      "?limit=201",
      "?limit=-1",
      "?limit=1.5",
      "?limit=abc",
      "?limit=",
      "?limit=1e1",
      "?limit=1&limit=2",
      "?before=0",
      "?before=-1",
      "?before=1.5",
      "?before=abc",
      "?before=",
      "?offset=1",
    ]) {
      const response = await history(id, query);

      expect.soft(response.status, query).toBe(400);
      expect.soft(response.body, query).toEqual({
        error: { code: "VALIDATION_ERROR", message: expect.any(String) },
      });
    }
  });

  it("responds 404 to an unknown Product and 400 to an invalid id", async () => {
    const unknown = await history(999);
    expect(unknown.status).toBe(404);
    expect(unknown.body.error.code).toBe("PRODUCT_NOT_FOUND");

    for (const id of ["abc", "0", "-1", "1.5", "%"]) {
      const response = await history(id);

      expect(response.status, id).toBe(400);
      expect(response.body.error.code, id).toBe("VALIDATION_ERROR");
    }
  });

  it("responds 401 without a session", async () => {
    const response = await history(await createProduct(), "", "");

    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe("UNAUTHENTICATED");
  });
});
