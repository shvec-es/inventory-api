import type { ErrorRequestHandler } from "express";
import { ApiError } from "../api-error.js";

export const errorHandler: ErrorRequestHandler = (error, _req, res, next) => {
  if (error instanceof ApiError && !res.headersSent) {
    res
      .status(error.status)
      .json({ error: { code: error.code, message: error.message } });
    return;
  }
  // Express throws this for a path parameter such as "%", before the route runs.
  // Any other URIError has no status and is a server error.
  if (
    error instanceof URIError &&
    "status" in error &&
    error.status === 400 &&
    !res.headersSent
  ) {
    res.status(400).json({
      error: {
        code: "VALIDATION_ERROR",
        message: "The URL contains invalid percent-encoding",
      },
    });
    return;
  }
  console.error("Unexpected error:", error);
  if (res.headersSent) {
    // The response has already started; let Express close the connection.
    next(error);
    return;
  }
  res.status(500).json({
    error: { code: "INTERNAL_ERROR", message: "Internal server error" },
  });
};
