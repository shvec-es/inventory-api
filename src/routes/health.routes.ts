import { Router } from "express";
import { getHealth } from "../controllers/health.controller.js";
import type { Db } from "../db/client.js";

export function healthRoutes(db: Db): Router {
  const router = Router();
  router.get("/health", getHealth(db));
  return router;
}
