import { Router } from "express";
import {
  getEmployees,
  postActivate,
  postDeactivate,
  postEmployee,
  putPassword,
} from "../controllers/employee.controller.js";
import type { Db } from "../db/client.js";
import { jsonBody } from "../middleware/json-body.js";
import { requireAdmin } from "../middleware/require-admin.js";

export function employeeRoutes(db: Db): Router {
  const router = Router();
  router.get("/employees", requireAdmin, getEmployees(db));
  router.post("/employees", requireAdmin, jsonBody, postEmployee(db));
  router.post("/employees/:id/deactivate", requireAdmin, postDeactivate(db));
  router.post("/employees/:id/activate", requireAdmin, postActivate(db));
  router.put(
    "/employees/:id/password",
    requireAdmin,
    jsonBody,
    putPassword(db),
  );
  return router;
}
