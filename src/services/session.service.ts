import { createHash, randomBytes } from "node:crypto";
import { and, eq, gt, lte, or } from "drizzle-orm";
import type { Db } from "../db/client.js";
import { employees, sessions } from "../db/schema.js";
import { type Employee, employeeColumns } from "./employee.service.js";

export const SESSION_LIFETIME_MS = 7 * 24 * 60 * 60 * 1000;
const TOKEN_BYTES = 32;

/**
 * Returns the token. The database keeps only its hash. Also deletes the session
 * of `replacedToken` and every expired session.
 */
export function createSession(
  db: Db,
  employeeId: number,
  replacedToken?: string,
): string {
  const token = randomBytes(TOKEN_BYTES).toString("base64url");
  const now = Date.now();
  db.transaction((tx) => {
    tx.delete(sessions)
      .where(
        or(
          lte(sessions.expiresAt, new Date(now)),
          replacedToken === undefined
            ? undefined
            : eq(sessions.tokenHash, hashToken(replacedToken)),
        ),
      )
      .run();
    tx.insert(sessions)
      .values({
        tokenHash: hashToken(token),
        employeeId,
        expiresAt: new Date(now + SESSION_LIFETIME_MS),
      })
      .run();
  });
  return token;
}

/**
 * Returns the Employee whose session this is, unless it is unknown or expired or
 * the Employee is deactivated.
 */
export function findSessionEmployee(
  db: Db,
  token: string,
): Employee | undefined {
  return db
    .select(employeeColumns)
    .from(sessions)
    .innerJoin(employees, eq(sessions.employeeId, employees.id))
    .where(
      and(
        eq(sessions.tokenHash, hashToken(token)),
        gt(sessions.expiresAt, new Date()),
        eq(employees.isActive, true),
      ),
    )
    .get();
}

/** Ends one session. Other sessions of the Employee stay. */
export function deleteSession(db: Db, token: string): void {
  db.delete(sessions)
    .where(eq(sessions.tokenHash, hashToken(token)))
    .run();
}

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}
