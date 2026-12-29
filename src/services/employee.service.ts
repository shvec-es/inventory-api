import Database from "better-sqlite3";
import { eq } from "drizzle-orm";
import { z } from "zod";
import type { Db } from "../db/client.js";
import { employees, sessions } from "../db/schema.js";
import { hashPassword } from "./password.service.js";

export type Employee = Omit<typeof employees.$inferSelect, "passwordHash">;

export const emailSchema = z.string().trim().toLowerCase().pipe(z.email());

export const passwordSchema = z.string().min(12).max(128);

export const newEmployeeSchema = z.strictObject({
  name: z.string().trim().min(1).max(100),
  email: emailSchema,
  password: passwordSchema,
});

export type NewEmployeeInput = z.input<typeof newEmployeeSchema>;
/** Already validated and normalized by `newEmployeeSchema`. */
export type NewEmployee = z.output<typeof newEmployeeSchema>;

export class EmailTakenError extends Error {
  constructor(email: string) {
    super(`The email ${email} is already taken`);
    this.name = "EmailTakenError";
  }
}

/** Every column except the password hash. */
export const employeeColumns = {
  id: employees.id,
  name: employees.name,
  email: employees.email,
  isAdmin: employees.isAdmin,
  isActive: employees.isActive,
  createdAt: employees.createdAt,
};

// SQLite compares text by character code, which puts "Є" and "І" before "А" and
// capital letters before small ones.
export const nameOrder = new Intl.Collator("uk");

/** Returns all Employees, active or not, sorted by name. */
export function listEmployees(db: Db): Employee[] {
  return db
    .select(employeeColumns)
    .from(employees)
    .orderBy(employees.id)
    .all()
    .sort((a, b) => nameOrder.compare(a.name, b.name));
}

/** Throws a `ZodError` if the input is invalid and `EmailTakenError` if the email is in use. */
export async function createAdmin(
  db: Db,
  input: NewEmployeeInput,
): Promise<Employee> {
  return insertEmployee(db, newEmployeeSchema.parse(input), { isAdmin: true });
}

/** Throws `EmailTakenError` if the email is in use. */
export function registerEmployee(
  db: Db,
  employee: NewEmployee,
): Promise<Employee> {
  return insertEmployee(db, employee, { isAdmin: false });
}

/**
 * Removes the Employee's access and ends all their sessions. Returns `false` if
 * there is no such Employee.
 */
export function deactivateEmployee(db: Db, id: number): boolean {
  return db.transaction((tx) => {
    tx.delete(sessions).where(eq(sessions.employeeId, id)).run();
    const { changes } = tx
      .update(employees)
      .set({ isActive: false })
      .where(eq(employees.id, id))
      .run();
    return changes > 0;
  });
}

/**
 * Gives access back without changing the password. Returns `false` if there is no
 * such Employee.
 */
export function activateEmployee(db: Db, id: number): boolean {
  const { changes } = db
    .update(employees)
    .set({ isActive: true })
    .where(eq(employees.id, id))
    .run();
  return changes > 0;
}

/**
 * Replaces the password and ends all sessions of the Employee. The password is
 * already validated by `passwordSchema`. Returns `false` if there is no such
 * Employee.
 */
export async function setEmployeePassword(
  db: Db,
  id: number,
  password: string,
): Promise<boolean> {
  const passwordHash = await hashPassword(password);
  return db.transaction((tx) => {
    tx.delete(sessions).where(eq(sessions.employeeId, id)).run();
    const { changes } = tx
      .update(employees)
      .set({ passwordHash })
      .where(eq(employees.id, id))
      .run();
    return changes > 0;
  });
}

async function insertEmployee(
  db: Db,
  { name, email, password }: NewEmployee,
  { isAdmin }: { isAdmin: boolean },
): Promise<Employee> {
  const passwordHash = await hashPassword(password);
  try {
    return db
      .insert(employees)
      .values({ name, email, passwordHash, isAdmin })
      .returning(employeeColumns)
      .get();
  } catch (error) {
    // Email is the only unique column that an insert sets.
    if (
      error instanceof Database.SqliteError &&
      error.code === "SQLITE_CONSTRAINT_UNIQUE"
    ) {
      throw new EmailTakenError(email);
    }
    throw error;
  }
}
