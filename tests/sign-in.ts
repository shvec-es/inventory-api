import type { Express } from "express";
import request from "supertest";
import type { Db } from "../src/db/client.js";
import { createAdmin } from "../src/services/employee.service.js";

export const olena = {
  name: "Olena Koval",
  email: "olena@example.com",
  password: "correct horse battery",
};

/** Creates the Admin Olena, as the command line does. */
export function createOlena(db: Db) {
  return createAdmin(db, olena);
}

/** Logs in as Olena over HTTP and returns the `Cookie` header for later requests. */
export async function signIn(app: Express): Promise<string> {
  const response = await request(app)
    .post("/auth/login")
    .send({ email: olena.email, password: olena.password })
    .expect(200);
  const cookie = response.get("Set-Cookie")?.[0]?.split(";")[0];
  if (!cookie) {
    throw new Error("Login did not set a cookie");
  }
  return cookie;
}
