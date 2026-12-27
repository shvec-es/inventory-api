# 02: Log in and require authentication by default

**What to build:** An Admin logs in with email and password, receives a session cookie that works for seven days, and can see who they are signed in as. Every route except the health check and login requires a session, including routes added later. See the [spec](../spec.md), sections "Access rules", "Sessions" and "API contract", and ADR-0002.

**Blocked by:** 01: Create an Admin from the command line.

**Status:** ready-for-agent

- [ ] `POST /auth/login` with correct credentials returns 200 with the Employee, without the password hash, and sets the session cookie. Email case does not matter.
- [ ] The cookie is `HttpOnly`, `SameSite=Lax`, `Path=/` and lasts seven days.
- [ ] `COOKIE_SECURE` accepts `true` or `false`, defaults to `false` and controls the `Secure` attribute. Any other value stops the server at startup.
- [ ] The database contains the SHA-256 hash of the token, and never the raw token.
- [ ] `GET /auth/me` returns 200 with the signed-in Employee.
- [ ] The authenticated Employee is available to request handlers.
- [ ] A missing, unknown or expired session returns 401 `UNAUTHENTICATED`.
- [ ] A session works just before seven days and fails after them, even when it was used in between.
- [ ] Deleting the session row makes its cookie stop working on the next request.
- [ ] One Employee can have several working sessions at once.
- [ ] An unknown email and a wrong password give identical 401 `INVALID_CREDENTIALS` responses, and both perform a password hash.
- [ ] Invalid fields, unknown fields and malformed JSON at login return 400 `VALIDATION_ERROR`. Unexpected errors still return 500 without details.
- [ ] Without a session, a protected route returns 401 even when the request body is malformed.
- [ ] `GET /health` still works without a session.
- [ ] An unknown route returns 401 without a session and 404 with one. The existing unknown-route test is updated.
- [ ] The existing configuration defaults test includes the new setting.
- [ ] The README and the example environment file describe the routes, the default protection and `COOKIE_SECURE`.
