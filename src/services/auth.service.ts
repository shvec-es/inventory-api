import { and, eq } from "drizzle-orm";
import type { Db } from "../db/client.js";
import { employees } from "../db/schema.js";
import { type Employee, employeeColumns } from "./employee.service.js";
import { hashPassword, verifyPassword } from "./password.service.js";
import { createSession } from "./session.service.js";

export interface Credentials {
  /** Trimmed and lowercased, as stored. */
  email: string;
  password: string;
}

/**
 * Starts a session in place of the one that `currentToken` belongs to, if any.
 * Returns `undefined` and keeps that session if the credentials are wrong or the
 * Employee is deactivated.
 */
export async function login(
  db: Db,
  { email, password }: Credentials,
  currentToken?: string,
): Promise<{ employee: Employee; token: string } | undefined> {
  const found = db
    .select({ id: employees.id, passwordHash: employees.passwordHash })
    .from(employees)
    .where(eq(employees.email, email))
    .get();
  if (!found) {
    // Take as long as for a wrong password, so that the response time does not
    // reveal which emails exist.
    await hashPassword(password);
    return undefined;
  }
  if (!(await verifyPassword(password, found.passwordHash))) {
    return undefined;
  }
  // Read again: the Employee can be deactivated or get a new password during the
  // password check.
  // Nothing may be awaited between this and createSession.
  const employee = db
    .select(employeeColumns)
    .from(employees)
    .where(
      and(
        eq(employees.id, found.id),
        eq(employees.isActive, true),
        eq(employees.passwordHash, found.passwordHash),
      ),
    )
    .get();
  if (!employee) {
    return undefined;
  }
  return {
    employee,
    token: createSession(db, employee.id, currentToken),
  };
}
