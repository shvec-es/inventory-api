import type { Request } from "express";
import { z } from "zod";
import { ApiError } from "../api-error.js";

/** Returns the validated body, or throws a 400 `VALIDATION_ERROR`. */
export function parseBody<T extends z.ZodType>(
  schema: T,
  req: Request,
): z.output<T> {
  const result = schema.safeParse(req.body);
  if (!result.success) {
    throw new ApiError(400, "VALIDATION_ERROR", z.prettifyError(result.error));
  }
  return result.data;
}
