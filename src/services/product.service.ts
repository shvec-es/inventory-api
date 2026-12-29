import Database from "better-sqlite3";
import { eq } from "drizzle-orm";
import { z } from "zod";
import type { Db } from "../db/client.js";
import { products, units } from "../db/schema.js";
import { nameOrder } from "./employee.service.js";

export type Product = typeof products.$inferSelect;

export const newProductSchema = z.strictObject({
  name: z.string().trim().min(1).max(100),
  // Converted here because SQLite ignores letter case only for ASCII, and an SKU
  // can be Cyrillic.
  sku: z.string().trim().toUpperCase().min(1).max(50),
  unit: z.enum(units),
});

/** Already validated and normalized by `newProductSchema`. */
export type NewProduct = z.output<typeof newProductSchema>;

export class SkuTakenError extends Error {
  constructor(sku: string) {
    super(`The SKU ${sku} is already taken`);
    this.name = "SkuTakenError";
  }
}

/** Returns all Products, sorted by name. */
export function listProducts(db: Db): Product[] {
  return db
    .select()
    .from(products)
    .orderBy(products.id)
    .all()
    .sort((a, b) => nameOrder.compare(a.name, b.name));
}

export function findProduct(db: Db, id: number): Product | undefined {
  return db.select().from(products).where(eq(products.id, id)).get();
}

/** Throws `SkuTakenError` if another Product has the SKU. */
export function createProduct(db: Db, product: NewProduct): Product {
  try {
    return db.insert(products).values(product).returning().get();
  } catch (error) {
    // The SKU is the only unique column that an insert sets.
    if (
      error instanceof Database.SqliteError &&
      error.code === "SQLITE_CONSTRAINT_UNIQUE"
    ) {
      throw new SkuTakenError(product.sku);
    }
    throw error;
  }
}
