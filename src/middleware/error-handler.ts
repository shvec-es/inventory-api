import type { ErrorRequestHandler } from "express";

export const errorHandler: ErrorRequestHandler = (error, _req, res, next) => {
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
