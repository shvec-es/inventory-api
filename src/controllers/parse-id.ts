import type { Request } from "express";
import { z } from "zod";
import { ApiError } from "../api-error.js";

/**
 * A positive integer from a path or a query. Digits only: Number() alone would
 * also accept "1e0", "0x1" and " 1".
 */
export const positiveIntegerSchema = z
  .string()
  .regex(/^\d+$/, { error: "Must be a positive integer" })
  .transform(Number)
  .pipe(z.int().positive());

/** Returns the `id` from the path, or throws a 400 `VALIDATION_ERROR`. */
export function parseId(req: Request): number {
  const result = positiveIntegerSchema.safeParse(req.params.id);
  if (!result.success) {
    throw new ApiError(
      400,
      "VALIDATION_ERROR",
      "The id must be a positive integer",
    );
  }
  return result.data;
}
