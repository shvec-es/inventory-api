import type { Request } from "express";
import { z } from "zod";
import { ApiError } from "../api-error.js";

// Digits only: Number() alone would also accept "1e0", "0x1" and " 1".
const idSchema = z
  .string()
  .regex(/^\d+$/)
  .transform(Number)
  .pipe(z.int().positive());

/** Returns the `id` from the path, or throws a 400 `VALIDATION_ERROR`. */
export function parseId(req: Request): number {
  const result = idSchema.safeParse(req.params.id);
  if (!result.success) {
    throw new ApiError(
      400,
      "VALIDATION_ERROR",
      "The id must be a positive integer",
    );
  }
  return result.data;
}
