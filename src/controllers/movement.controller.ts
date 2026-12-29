import type { RequestHandler } from "express";
import { z } from "zod";
import { ApiError } from "../api-error.js";
import type { Db } from "../db/client.js";
import {
  FractionalQuantityError,
  InsufficientStockError,
  listMovements,
  type Movement,
  newMovementSchema,
  recordMovement,
} from "../services/movement.service.js";
import { parseBody } from "./parse-body.js";
import { parseId, positiveIntegerSchema } from "./parse-id.js";
import { parseQuery } from "./parse-query.js";
import { productNotFound } from "./product.controller.js";

const historyQuerySchema = z.strictObject({
  limit: positiveIntegerSchema.pipe(z.number().max(200)).default(50),
  before: positiveIntegerSchema.optional(),
});

export function getMovements(db: Db): RequestHandler {
  return (req, res) => {
    const id = parseId(req);
    const query = parseQuery(historyQuerySchema, req);
    const movements = listMovements(db, id, query);
    if (!movements) {
      throw productNotFound(id);
    }
    res.status(200).json(movements);
  };
}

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
