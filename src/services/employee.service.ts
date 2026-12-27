import Database from "better-sqlite3";
import { z } from "zod";
import type { Db } from "../db/client.js";
import { employees } from "../db/schema.js";
import { hashPassword } from "./password.service.js";

export type Employee = Omit<typeof employees.$inferSelect, "passwordHash">;

export const emailSchema = z.string().trim().toLowerCase().pipe(z.email());

const newEmployeeSchema = z.object({
  name: z.string().trim().min(1).max(100),
  email: emailSchema,
  password: z.string().min(12).max(128),
});

export type NewEmployeeInput = z.input<typeof newEmployeeSchema>;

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

/** Throws a `ZodError` if the input is invalid and `EmailTakenError` if the email is in use. */
export async function createAdmin(
  db: Db,
  input: NewEmployeeInput,
): Promise<Employee> {
  const { name, email, password } = newEmployeeSchema.parse(input);
  const passwordHash = await hashPassword(password);
  try {
    return db
      .insert(employees)
      .values({ name, email, passwordHash, isAdmin: true })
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
