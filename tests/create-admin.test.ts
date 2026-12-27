import { scryptSync } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { Db } from "../src/db/client.js";
import { employees } from "../src/db/schema.js";
import { createAdmin } from "../src/services/employee.service.js";
import { openTestDatabase } from "./test-database.js";

const validInput = {
  name: "Olena Koval",
  email: "olena@example.com",
  password: "correct horse battery",
};

let db: Db;

beforeEach(() => {
  db = openTestDatabase();
});

afterEach(() => {
  db.$client.close();
});

describe("createAdmin", () => {
  it("creates an active Admin", async () => {
    const admin = await createAdmin(db, validInput);

    expect(admin).toEqual({
      id: expect.any(Number),
      name: "Olena Koval",
      email: "olena@example.com",
      isAdmin: true,
      isActive: true,
      createdAt: expect.any(Date),
    });
  });

  // Not visible through the function's result, so read the database directly.
  it("stores a scrypt hash with its cost parameters, not the password", async () => {
    await createAdmin(db, validInput);

    const row = db.select().from(employees).get();
    expect(JSON.stringify(row)).not.toContain(validInput.password);
    const [algorithm, N, r, p, salt, hash] = row?.passwordHash.split("$") ?? [];
    expect(algorithm).toBe("scrypt");
    const expected = scryptSync(
      validInput.password,
      Buffer.from(salt ?? "", "base64"),
      64,
      { N: Number(N), r: Number(r), p: Number(p) },
    );
    expect(hash).toBe(expected.toString("base64"));
  });

  it("salts each password separately", async () => {
    await createAdmin(db, validInput);
    await createAdmin(db, { ...validInput, email: "taras@example.com" });

    const [first, second] = db.select().from(employees).all();
    expect(first?.passwordHash).not.toBe(second?.passwordHash);
  });

  it("trims the name, and trims and lowercases the email", async () => {
    const admin = await createAdmin(db, {
      ...validInput,
      name: "  Olena Koval ",
      email: " Olena@Example.COM  ",
    });

    expect(admin).toMatchObject({
      name: "Olena Koval",
      email: "olena@example.com",
    });
  });

  it.each([
    ["name", "   "],
    ["name", "a".repeat(101)],
    ["email", "not-an-email"],
    ["password", "a".repeat(11)],
    ["password", "a".repeat(129)],
  ])("rejects an invalid %s (%j) and changes nothing", async (field, value) => {
    await expect(
      createAdmin(db, { ...validInput, [field]: value }),
    ).rejects.toThrow(new RegExp(field));

    expect(db.select().from(employees).all()).toEqual([]);
  });

  it.each([
    ["name", "a"],
    ["name", "a".repeat(100)],
    ["password", "a".repeat(12)],
    ["password", "a".repeat(128)],
  ])("accepts a %s at the length limit (%j)", async (field, value) => {
    await createAdmin(db, { ...validInput, [field]: value });

    expect(db.select().from(employees).all()).toHaveLength(1);
  });

  it("rejects a taken email in any letter case and changes nothing", async () => {
    await createAdmin(db, validInput);
    const before = db.select().from(employees).all();

    await expect(
      createAdmin(db, {
        name: "Taras Bondar",
        email: "OLENA@example.com",
        password: "another long password",
      }),
    ).rejects.toThrow("The email olena@example.com is already taken");

    expect(db.select().from(employees).all()).toEqual(before);
  });
});
