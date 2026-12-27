import type { RequestHandler } from "express";
import { z } from "zod";
import { ApiError } from "../api-error.js";
import type { Db } from "../db/client.js";
import {
  activateEmployee,
  deactivateEmployee,
  EmailTakenError,
  listEmployees,
  newEmployeeSchema,
  passwordSchema,
  registerEmployee,
  setEmployeePassword,
} from "../services/employee.service.js";
import { parseBody } from "./parse-body.js";
import { parseId } from "./parse-id.js";

const newPasswordSchema = z.strictObject({ password: passwordSchema });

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

export function postDeactivate(db: Db): RequestHandler {
  return (req, res) => {
    const id = parseId(req);
    // This is what keeps at least one active Admin.
    if (id === res.locals.employee.id) {
      throw new ApiError(
        409,
        "CANNOT_DEACTIVATE_SELF",
        "You cannot deactivate yourself",
      );
    }
    if (!deactivateEmployee(db, id)) {
      throw employeeNotFound(id);
    }
    res.status(204).end();
  };
}

export function postActivate(db: Db): RequestHandler {
  return (req, res) => {
    const id = parseId(req);
    if (!activateEmployee(db, id)) {
      throw employeeNotFound(id);
    }
    res.status(204).end();
  };
}

export function putPassword(db: Db): RequestHandler {
  return async (req, res) => {
    const id = parseId(req);
    const { password } = parseBody(newPasswordSchema, req);
    if (!(await setEmployeePassword(db, id, password))) {
      throw employeeNotFound(id);
    }
    res.status(204).end();
  };
}

function employeeNotFound(id: number): ApiError {
  return new ApiError(
    404,
    "EMPLOYEE_NOT_FOUND",
    `No Employee has the id ${id}`,
  );
}
