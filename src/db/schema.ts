import { index, integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const employees = sqliteTable("employees", {
  id: integer("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  isAdmin: integer("is_admin", { mode: "boolean" }).notNull().default(false),
  isActive: integer("is_active", { mode: "boolean" }).notNull().default(true),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

export const sessions = sqliteTable("sessions", {
  // The SHA-256 hash of the token; the token itself is never stored.
  tokenHash: text("token_hash").primaryKey(),
  employeeId: integer("employee_id")
    .notNull()
    .references(() => employees.id),
  expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
});

export const units = ["pcs", "kg", "l", "m"] as const;

export const products = sqliteTable("products", {
  id: integer("id").primaryKey(),
  name: text("name").notNull(),
  // Always in upper case, so that letter case does not matter for uniqueness.
  sku: text("sku").notNull().unique(),
  unit: text("unit", { enum: units }).notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

/** Quantities are stored as integers in thousandths of the Unit. See ADR 0003. */
export const QUANTITY_SCALE = 1000;

export const movementTypes = ["receipt", "write-off"] as const;

// Movements are never changed or deleted. See ADR 0003.
export const movements = sqliteTable(
  "movements",
  {
    id: integer("id").primaryKey(),
    productId: integer("product_id")
      .notNull()
      .references(() => products.id),
    employeeId: integer("employee_id")
      .notNull()
      .references(() => employees.id),
    type: text("type", { enum: movementTypes }).notNull(),
    // In units of 1 / QUANTITY_SCALE, always positive; the type gives the direction.
    quantity: integer("quantity").notNull(),
    comment: text("comment"),
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .notNull()
      .$defaultFn(() => new Date()),
  },
  (table) => [index("movements_product_id_idx").on(table.productId)],
);
