import { Router } from "express";
import { postReceipt } from "../controllers/movement.controller.js";
import type { Db } from "../db/client.js";
import { jsonBody } from "../middleware/json-body.js";

export function movementRoutes(db: Db): Router {
  const router = Router();
  router.post("/products/:id/receipts", jsonBody, postReceipt(db));
  return router;
}
