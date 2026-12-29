import { z } from "zod";
import type { Db } from "../db/client.js";
import { movements, QUANTITY_SCALE } from "../db/schema.js";
import type { Employee } from "./employee.service.js";
import { findProduct, type Product } from "./product.service.js";

export type Movement = Omit<
  typeof movements.$inferSelect,
  "productId" | "employeeId"
> & { employee: Pick<Employee, "id" | "name"> };

export const newMovementSchema = z.strictObject({
  quantity: z
    .number()
    .positive()
    .max(1_000_000)
    // Compared after converting back, because 1.005 * 1000 is not a whole number
    // in floating point.
    .refine((quantity) => toStored(quantity) / QUANTITY_SCALE === quantity, {
      error: "Must have at most 3 decimal places",
    }),
  comment: z.string().trim().min(1).max(500).optional(),
});

/** Already validated and normalized by `newMovementSchema`. */
export type NewMovement = z.output<typeof newMovementSchema>;

export class FractionalQuantityError extends Error {
  constructor() {
    super("The quantity must be whole, because the Product's Unit is pcs");
    this.name = "FractionalQuantityError";
  }
}

export class InsufficientStockError extends Error {
  constructor({ stock, unit }: Product) {
    super(`The Write-off is larger than the current Stock of ${stock} ${unit}`);
    this.name = "InsufficientStockError";
  }
}

/**
 * Records a Receipt or a Write-off of the Product by the Employee. Returns
 * `undefined` if there is no such Product. Throws `FractionalQuantityError` if
 * its Unit allows only whole quantities, and `InsufficientStockError` if a
 * Write-off is larger than the Stock.
 */
export function recordMovement(
  db: Db,
  productId: number,
  employee: Employee,
  type: Movement["type"],
  { quantity, comment }: NewMovement,
): Movement | undefined {
  return db.transaction((tx) => {
    const product = findProduct(tx, productId);
    if (!product) {
      return undefined;
    }
    if (product.unit === "pcs" && !Number.isInteger(quantity)) {
      throw new FractionalQuantityError();
    }
    // Exact: both numbers are whole thousandths divided by the same scale.
    if (type === "write-off" && quantity > product.stock) {
      throw new InsufficientStockError(product);
    }
    const recorded = tx
      .insert(movements)
      .values({
        productId,
        employeeId: employee.id,
        type,
        quantity: toStored(quantity),
        comment,
      })
      .returning({
        id: movements.id,
        type: movements.type,
        comment: movements.comment,
        createdAt: movements.createdAt,
      })
      .get();
    return {
      ...recorded,
      quantity,
      employee: { id: employee.id, name: employee.name },
    };
  });
}

function toStored(quantity: number): number {
  return Math.round(quantity * QUANTITY_SCALE);
}
