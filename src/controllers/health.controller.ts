import type { RequestHandler } from "express";
import type { Db } from "../db/client.js";
import { isDatabaseHealthy } from "../services/health.service.js";

export function getHealth(db: Db): RequestHandler {
  return (_req, res) => {
    if (isDatabaseHealthy(db)) {
      res.status(200).json({ status: "ok" });
    } else {
      res.status(503).json({ status: "error" });
    }
  };
}
