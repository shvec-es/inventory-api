import { Router } from "express";
import {
  getMe,
  postLogin,
  postLogout,
} from "../controllers/auth.controller.js";
import type { Db } from "../db/client.js";
import { jsonBody } from "../middleware/json-body.js";

/** Public, unlike the other authentication routes. */
export function loginRoutes(
  db: Db,
  options: { cookieSecure: boolean },
): Router {
  const router = Router();
  router.post("/auth/login", jsonBody, postLogin(db, options));
  return router;
}

export function authRoutes(db: Db, options: { cookieSecure: boolean }): Router {
  const router = Router();
  router.get("/auth/me", getMe);
  router.post("/auth/logout", postLogout(db, options));
  return router;
}
