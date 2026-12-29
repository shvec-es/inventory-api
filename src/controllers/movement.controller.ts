import type { RequestHandler } from "express";
import { ApiError } from "../api-error.js";
import type { Db } from "../db/client.js";
import {
  FractionalQuantityError,
  InsufficientStockError,
  type Movement,
  newMovementSchema,
  recordMovement,
} from "../services/movement.service.js";
import { parseBody } from "./parse-body.js";
import { parseId } from "./parse-id.js";
import { productNotFound } from "./product.controller.js";

export function postMovement(db: Db, type: Movement["type"]): RequestHandler {
  return (req, res) => {
    const id = parseId(req);
    const newMovement = parseBody(newMovementSchema, req);
    try {
      const movement = recordMovement(
        db,
        id,
        res.locals.employee,
        type,
        newMovement,
      );
      if (!movement) {
        throw productNotFound(id);
      }
      res.status(201).json(movement);
    } catch (error) {
      if (error instanceof FractionalQuantityError) {
        throw new ApiError(400, "VALIDATION_ERROR", error.message);
      }
      if (error instanceof InsufficientStockError) {
        throw new ApiError(409, "INSUFFICIENT_STOCK", error.message);
      }
      throw error;
    }
  };
}
