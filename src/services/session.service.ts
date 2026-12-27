import { createHash, randomBytes } from "node:crypto";
import { and, eq, gt } from "drizzle-orm";
import type { Db } from "../db/client.js";
import { employees, sessions } from "../db/schema.js";
import { type Employee, employeeColumns } from "./employee.service.js";

export const SESSION_LIFETIME_MS = 7 * 24 * 60 * 60 * 1000;
const TOKEN_BYTES = 32;

/** Returns the token. The database keeps only its hash. */
export function createSession(db: Db, employeeId: number): string {
  const token = randomBytes(TOKEN_BYTES).toString("base64url");
  db.insert(sessions)
    .values({
      tokenHash: hashToken(token),
      employeeId,
      expiresAt: new Date(Date.now() + SESSION_LIFETIME_MS),
    })
    .run();
  return token;
}

/** Returns the Employee whose session this is, unless it is unknown or expired. */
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
      ),
    )
    .get();
}

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}
