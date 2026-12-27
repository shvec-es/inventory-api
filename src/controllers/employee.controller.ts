import type { RequestHandler } from "express";
import { ApiError } from "../api-error.js";
import type { Db } from "../db/client.js";
import {
  EmailTakenError,
  listEmployees,
  newEmployeeSchema,
  registerEmployee,
} from "../services/employee.service.js";
import { parseBody } from "./parse-body.js";

export function getEmployees(db: Db): RequestHandler {
  return (_req, res) => {
    res.status(200).json(listEmployees(db));
  };
}

export function postEmployee(db: Db): RequestHandler {
  return async (req, res) => {
    const newEmployee = parseBody(newEmployeeSchema, req);
    try {
      res.status(201).json(await registerEmployee(db, newEmployee));
    } catch (error) {
      if (error instanceof EmailTakenError) {
        throw new ApiError(409, "EMAIL_TAKEN", error.message);
      }
      throw error;
    }
  };
}
