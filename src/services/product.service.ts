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

export const productChangesSchema = newProductSchema
  .partial()
  .refine((changes) => Object.keys(changes).length > 0, {
    error: "Must contain at least one field to change",
  });

/** Already validated and normalized by `productChangesSchema`. */
export type ProductChanges = z.output<typeof productChangesSchema>;

export class SkuTakenError extends Error {
  constructor(sku: string) {
    super(`The SKU ${sku} is already taken`);
    this.name = "SkuTakenError";
  }
}

export class UnitLockedError extends Error {
  constructor() {
    super("The Unit cannot change, because the Product has Movements");
    this.name = "UnitLockedError";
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
    throw isUniqueViolation(error) ? new SkuTakenError(product.sku) : error;
  }
}

/**
 * Changes only the given fields. Returns `undefined` if there is no such
 * Product. Throws `UnitLockedError` if the Unit would change but the Product has
 * Movements, and `SkuTakenError` if another Product has the SKU.
 */
export function changeProduct(
  db: Db,
  id: number,
  changes: ProductChanges,
): Product | undefined {
  return db.transaction((tx) => {
    const product = findProduct(tx, id);
    if (!product) {
      return undefined;
    }
    if (
      changes.unit !== undefined &&
      changes.unit !== product.unit &&
      hasMovements(tx, id)
    ) {
      throw new UnitLockedError();
    }
    try {
      const changed = tx
        .update(products)
        .set(changes)
        .where(eq(products.id, id))
        .returning()
        .get();
      return { ...changed, stock: product.stock };
    } catch (error) {
      throw changes.sku !== undefined && isUniqueViolation(error)
        ? new SkuTakenError(changes.sku)
        : error;
    }
  });
}

/** Stock cannot tell this, because it is also 0 after equal Movements. */
function hasMovements(db: Pick<Db, "select">, productId: number): boolean {
  const movement = db
    .select({ id: movements.id })
    .from(movements)
    .where(eq(movements.productId, productId))
    .limit(1)
    .get();
  return movement !== undefined;
}

/** The SKU is the only unique column of a Product that a write sets. */
function isUniqueViolation(error: unknown): boolean {
  return (
    error instanceof Database.SqliteError &&
    error.code === "SQLITE_CONSTRAINT_UNIQUE"
  );
}
