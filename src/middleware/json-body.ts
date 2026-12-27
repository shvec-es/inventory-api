import express, { type RequestHandler } from "express";
import { ApiError } from "../api-error.js";

const parseJson = express.json();

/**
 * Parses a JSON request body. Add it to each route that needs a body, after the
 * access checks, so that they run before the body is read.
 */
export const jsonBody: RequestHandler = (req, res, next) => {
  parseJson(req, res, (error?: { status?: number }) => {
    if (error?.status && error.status < 500) {
      // The original error is dropped because it can contain the body, and so a
      // password.
      next(
        new ApiError(
          400,
          "VALIDATION_ERROR",
          "The request body could not be parsed as JSON",
        ),
      );
      return;
    }
    next(error);
  });
};
