import type { RequestHandler } from "express";
import { ApiError } from "../api-error.js";

/**
 * Lets only an Admin through. Add it to a route behind `requireSession`, before
 * `jsonBody`, so that it runs before the body is read.
 */
export const requireAdmin: RequestHandler = (_req, res, next) => {
  if (!res.locals.employee.isAdmin) {
    throw new ApiError(403, "FORBIDDEN", "Only an Admin can do this");
  }
  next();
};
