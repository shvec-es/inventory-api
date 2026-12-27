import Database from "better-sqlite3";
import { z } from "zod";
import type { Db } from "../db/client.js";
import { employees } from "../db/schema.js";
import { hashPassword } from "./password.service.js";

export type Employee = Omit<typeof employees.$inferSelect, "passwordHash">;

export const emailSchema = z.string().trim().toLowerCase().pipe(z.email());

export const newEmployeeSchema = z.strictObject({
  name: z.string().trim().min(1).max(100),
  email: emailSchema,
  password: z.string().min(12).max(128),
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
const nameOrder = new Intl.Collator("uk");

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
