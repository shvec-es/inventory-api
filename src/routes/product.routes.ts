import { Router } from "express";
import {
  getProduct,
  getProducts,
  patchProduct,
  postProduct,
} from "../controllers/product.controller.js";
import type { Db } from "../db/client.js";
import { jsonBody } from "../middleware/json-body.js";
import { requireAdmin } from "../middleware/require-admin.js";

export function productRoutes(db: Db): Router {
  const router = Router();
  router.get("/products", getProducts(db));
  router.get("/products/:id", getProduct(db));
  router.post("/products", requireAdmin, jsonBody, postProduct(db));
  router.patch("/products/:id", requireAdmin, jsonBody, patchProduct(db));
  return router;
}
