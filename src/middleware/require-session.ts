import type { RequestHandler } from "express";
import { ApiError } from "../api-error.js";
import type { Db } from "../db/client.js";
import type { Employee } from "../services/employee.service.js";
import { findSessionEmployee } from "../services/session.service.js";
import { readSessionToken } from "../session-cookie.js";

declare global {
  namespace Express {
    interface Locals {
      /** The signed-in Employee. Set only on routes behind `requireSession`. */
      employee: Employee;
      /** The token of the current session. Set together with `employee`. */
      sessionToken: string;
    }
  }
}

export function requireSession(db: Db): RequestHandler {
  return (req, res, next) => {
    const token = readSessionToken(req);
    const employee = token && findSessionEmployee(db, token);
    if (!employee) {
      throw new ApiError(401, "UNAUTHENTICATED", "Log in to continue");
    }
    res.locals.employee = employee;
    res.locals.sessionToken = token;
    next();
  };
}
