import type { RequestHandler } from "express";
import { z } from "zod";
import { ApiError } from "../api-error.js";
import type { Db } from "../db/client.js";
import { login } from "../services/auth.service.js";
import { emailSchema } from "../services/employee.service.js";
import { deleteSession } from "../services/session.service.js";
import {
  clearSessionCookie,
  readSessionToken,
  setSessionCookie,
} from "../session-cookie.js";
import { parseBody } from "./parse-body.js";

// No length limits on the password: one that is too short or too long is just
// wrong.
const credentialsSchema = z.strictObject({
  email: emailSchema,
  password: z.string(),
});

export const getMe: RequestHandler = (_req, res) => {
  res.status(200).json(res.locals.employee);
};

export function postLogin(
  db: Db,
  { cookieSecure }: { cookieSecure: boolean },
): RequestHandler {
  return async (req, res) => {
    const result = await login(
      db,
      parseBody(credentialsSchema, req),
      readSessionToken(req),
    );
    if (!result) {
      throw new ApiError(401, "INVALID_CREDENTIALS", "Wrong email or password");
    }
    setSessionCookie(res, result.token, { secure: cookieSecure });
    res.status(200).json(result.employee);
  };
}

export function postLogout(
  db: Db,
  { cookieSecure }: { cookieSecure: boolean },
): RequestHandler {
  return (_req, res) => {
    deleteSession(db, res.locals.sessionToken);
    clearSessionCookie(res, { secure: cookieSecure });
    res.status(204).end();
  };
}
