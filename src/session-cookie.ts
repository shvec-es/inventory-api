import type { Request, Response } from "express";
import { SESSION_LIFETIME_MS } from "./services/session.service.js";

const COOKIE_NAME = "session";

export function setSessionCookie(
  res: Response,
  token: string,
  { secure }: { secure: boolean },
): void {
  res.cookie(COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_LIFETIME_MS,
    secure,
  });
}

export function readSessionToken(req: Request): string | undefined {
  const prefix = `${COOKIE_NAME}=`;
  // Tokens are base64url, so the value needs no decoding.
  return req.headers.cookie
    ?.split(";")
    .map((pair) => pair.trim())
    .find((pair) => pair.startsWith(prefix))
    ?.slice(prefix.length);
}
