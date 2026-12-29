import express, { type Express } from "express";
import type { Db } from "./db/client.js";
import { errorHandler } from "./middleware/error-handler.js";
import { notFound } from "./middleware/not-found.js";
import { requireSession } from "./middleware/require-session.js";
import { authRoutes, loginRoutes } from "./routes/auth.routes.js";
import { employeeRoutes } from "./routes/employee.routes.js";
import { healthRoutes } from "./routes/health.routes.js";
import { movementRoutes } from "./routes/movement.routes.js";
import { productRoutes } from "./routes/product.routes.js";

export function createApp({
  db,
  cookieSecure,
}: {
  db: Db;
  cookieSecure: boolean;
}): Express {
  const app = express();
  // Public routes. Everything after requireSession needs a session.
  app.use(healthRoutes(db));
  app.use(loginRoutes(db, { cookieSecure }));

  app.use(requireSession(db));
  app.use(authRoutes(db, { cookieSecure }));
  app.use(employeeRoutes(db));
  app.use(productRoutes(db));
  app.use(movementRoutes(db));
  app.use(notFound);
  app.use(errorHandler);
  return app;
}
