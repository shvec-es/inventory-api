import type { RequestHandler } from "express";
import { ApiError } from "../api-error.js";
import type { Db } from "../db/client.js";
import {
  FractionalQuantityError,
  newMovementSchema,
  recordReceipt,
} from "../services/movement.service.js";
import { parseBody } from "./parse-body.js";
import { parseId } from "./parse-id.js";
import { productNotFound } from "./product.controller.js";

export function postReceipt(db: Db): RequestHandler {
  return (req, res) => {
    const id = parseId(req);
    const receipt = parseBody(newMovementSchema, req);
    try {
      const movement = recordReceipt(db, id, res.locals.employee, receipt);
      if (!movement) {
        throw productNotFound(id);
      }
      res.status(201).json(movement);
    } catch (error) {
      if (error instanceof FractionalQuantityError) {
        throw new ApiError(400, "VALIDATION_ERROR", error.message);
      }
      throw error;
    }
  };
}
