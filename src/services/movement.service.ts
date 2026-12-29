import { eq } from "drizzle-orm";
import { z } from "zod";
import type { Db } from "../db/client.js";
import { movements, products, QUANTITY_SCALE } from "../db/schema.js";
import type { Employee } from "./employee.service.js";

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

/**
 * Records that the Employee received a quantity of the Product. Returns
 * `undefined` if there is no such Product, and throws `FractionalQuantityError`
 * if its Unit allows only whole quantities.
 */
export function recordReceipt(
  db: Db,
  productId: number,
  employee: Employee,
  { quantity, comment }: NewMovement,
): Movement | undefined {
  return db.transaction((tx) => {
    const product = tx
      .select({ unit: products.unit })
      .from(products)
      .where(eq(products.id, productId))
      .get();
    if (!product) {
      return undefined;
    }
    if (product.unit === "pcs" && !Number.isInteger(quantity)) {
      throw new FractionalQuantityError();
    }
    const recorded = tx
      .insert(movements)
      .values({
        productId,
        employeeId: employee.id,
        type: "receipt",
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
