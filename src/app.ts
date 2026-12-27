import express, { type Express } from "express";
import type { Db } from "./db/client.js";
import { errorHandler } from "./middleware/error-handler.js";
import { notFound } from "./middleware/not-found.js";
import { healthRoutes } from "./routes/health.routes.js";

export function createApp({ db }: { db: Db }): Express {
  const app = express();
  app.use(healthRoutes(db));
  app.use(notFound);
  app.use(errorHandler);
  return app;
}
