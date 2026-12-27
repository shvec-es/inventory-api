import type { CookieOptions, Request, Response } from "express";
import { SESSION_LIFETIME_MS } from "./services/session.service.js";

const COOKIE_NAME = "session";

/** A browser clears a cookie only if these match the ones it was set with. */
function cookieAttributes(secure: boolean): CookieOptions {
  return { httpOnly: true, sameSite: "lax", path: "/", secure };
}

export function setSessionCookie(
  res: Response,
  token: string,
  { secure }: { secure: boolean },
): void {
  res.cookie(COOKIE_NAME, token, {
    ...cookieAttributes(secure),
    maxAge: SESSION_LIFETIME_MS,
  });
}

export function clearSessionCookie(
  res: Response,
  { secure }: { secure: boolean },
): void {
  res.clearCookie(COOKIE_NAME, cookieAttributes(secure));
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
