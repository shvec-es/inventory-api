import Database from "better-sqlite3";
import { eq, sql } from "drizzle-orm";
import { z } from "zod";
import type { Db } from "../db/client.js";
import { movements, products, QUANTITY_SCALE, units } from "../db/schema.js";
import { nameOrder } from "./employee.service.js";

export type Product = typeof products.$inferSelect & { stock: number };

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

const productColumns = {
  id: products.id,
  name: products.name,
  sku: products.sku,
  unit: products.unit,
  // Summed as integers and divided last, so that the result is exact.
  stock: sql<number>`coalesce(sum(
    case ${movements.type}
      when 'receipt' then ${movements.quantity}
      else -${movements.quantity}
    end
  ), 0)`.mapWith((total: number) => total / QUANTITY_SCALE),
  createdAt: products.createdAt,
};

/** Selects Products with their Stock, which is computed from the Movements. */
function selectProducts(db: Pick<Db, "select">) {
  return db
    .select(productColumns)
    .from(products)
    .leftJoin(movements, eq(movements.productId, products.id))
    .groupBy(products.id);
}

/** Returns all Products, sorted by name. */
export function listProducts(db: Db): Product[] {
  return selectProducts(db)
    .orderBy(products.id)
    .all()
    .sort((a, b) => nameOrder.compare(a.name, b.name));
}

/** Also accepts a transaction, for a check that must be in it. */
export function findProduct(
  db: Pick<Db, "select">,
  id: number,
): Product | undefined {
  return selectProducts(db).where(eq(products.id, id)).get();
}

/** Throws `SkuTakenError` if another Product has the SKU. */
export function createProduct(db: Db, product: NewProduct): Product {
  try {
    const created = db.insert(products).values(product).returning().get();
    // A new Product has no Movements yet.
    return { ...created, stock: 0 };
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
