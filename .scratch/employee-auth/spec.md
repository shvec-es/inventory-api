# Employee authentication

Status: ready-for-agent

## Problem Statement

Anyone who can reach the Inventory API can call it. The store has no way to tell which Employee makes a request, to keep strangers out, or to remove access when an Employee leaves. As inventory endpoints are added, each one would be open unless its author remembered to protect it.

## Solution

Employees sign in with email and password and get a session that lasts seven days. An Admin registers Employees and manages their access. Without authentication, only the health check and login are available. Every other route, including routes added later, requires a session by default. Deleting a session revokes it immediately.

## User Stories

### Signing in and out

1. As an Employee, I want to log in with my email and password, so that I can use the API.
2. As an Employee, I want the case of my email to be ignored at login, so that typing it differently does not lock me out.
3. As an Employee, I want to stay signed in for seven days, so that I do not log in every shift.
4. As an Employee, I want to be signed in on several devices at once, so that I can use both a phone and a computer.
5. As an Employee, I want to log out, so that nobody else can continue my session on a shared device.
6. As an Employee, I want logout to end only the current session, so that my other devices stay signed in.
7. As an Employee, I want a repeated login in the same browser to replace my old session, so that unused sessions do not stay valid.
8. As an Employee, I want to see who I am signed in as, so that a client can show my name and rights.
9. As an Employee, I want a clear error when my session is missing or expired, so that I know to log in again.
10. As an Employee, I want a failed login to say that the credentials are wrong, so that I can try again.

### Managing Employees

11. As an Admin, I want to register an Employee with a name, email and initial password, so that they can start work.
12. As an Admin, I want a clear error when an email is already taken, so that I do not create duplicates.
13. As an Admin, I want invalid data to be rejected with an explanation, so that I can correct it.
14. As an Admin, I want to list all Employees, including deactivated ones, so that I can see who has access.
15. As an Admin, I want to deactivate an Employee, so that a person who has left loses access immediately.
16. As an Admin, I want to activate a deactivated Employee, so that I can correct a mistake or let a returning person use the same email.
17. As an Admin, I want to set a new password for an Employee, so that a forgotten password does not lock them out for good.
18. As an Admin, I want a new password to end all sessions of that Employee, so that a person who knew the old one loses access.
19. As an Admin, I want to deactivate another Admin, so that a departed Admin loses access.
20. As an Admin, I want to be prevented from deactivating myself, so that at least one active Admin always remains.
21. As an Admin, I want to be the only one who can manage Employees, so that other Employees cannot grant or remove access.

### Operating the API

22. As the operator, I want to create an Admin from the command line, so that a new installation has its first Admin.
23. As the operator, I want the password prompt to be hidden, so that the password does not appear on screen or in shell history.
24. As the operator, I want to create another Admin from the command line, so that I can recover when the only Admin forgets their password.
25. As the operator, I want the command to fail without changes when the email is taken, so that I cannot overwrite an Employee.
26. As the operator, I want the health check to stay public, so that monitoring needs no credentials.
27. As the operator, I want to turn on secure cookies with a setting, so that the API can run behind HTTPS.
28. As the operator, I want expired sessions to be cleaned up, so that the database does not grow without limit.

### Security and development

29. As the store owner, I want passwords and session tokens stored only as hashes, so that a leaked database file gives nobody access.
30. As the store owner, I want login to answer the same way for an unknown email, a wrong password and a deactivated Employee, so that nobody can discover registered emails.
31. As a developer, I want new routes to require authentication by default, so that I cannot expose one by accident.
32. As a developer, I want the authenticated Employee to be available to request handlers, so that future endpoints know who is acting.

## Implementation Decisions

### Access rules

- Public routes are registered first: health check and login. The authentication check comes after them and before everything else, including the not-found handler.
- An unknown route therefore returns 401 without a session and 404 with one. This changes current behavior.
- Checks run in this order: authentication, Admin rights, request validation. Request bodies on protected routes are parsed only after authentication.
- All Employee management routes require an Admin.

### Data model

- **Employees**: `id` (integer), `name`, `email` (unique), password hash, `isAdmin`, `isActive`, `createdAt`. Employees are never deleted, because future inventory records may refer to them.
- **Sessions**: token hash (unique), Employee reference, expiry time. An Employee can have many sessions.
- These are the project's first tables, so the change includes its first generated migration. The server still does not apply migrations itself.

### Sessions

- See ADR-0002. The token is 256 random bits. The cookie holds the token; the database holds only its SHA-256 hash.
- A session expires seven days after login and is never extended. The cookie has the same lifetime.
- The cookie is `HttpOnly`, `SameSite=Lax`, `Path=/`. `Secure` depends on configuration.
- Every authenticated request checks that the session exists, has not expired, and belongs to an active Employee.
- A successful login deletes all expired sessions and the session whose token came with the request. Sessions on other devices stay.
- Password verification is asynchronous, so an Employee can be deactivated or get a new password while it runs. Immediately before creating the session, login confirms that the Employee is still active and the password hash is unchanged.
- Deactivating an Employee or setting a password deletes all their sessions in the same transaction as the change.

### Passwords and input

- Passwords are hashed with the asynchronous `scrypt` from Node's crypto module, with a random salt per password. The cost parameters are stored with the hash, so they can change later.
- A new password has 12 to 128 characters, with no rules about character types. Login does not apply the minimum, so a short wrong password is just a failed login.
- Emails are trimmed and lowercased before storage and lookup. They are not verified.
- Names are trimmed and have 1 to 100 characters.
- Request bodies are JSON and reject unknown fields. Registering an Employee with `isAdmin` is therefore an error.
- For an unknown email, login still performs a password hash, so response time does not reveal which emails exist.

### API contract

An Employee in a response has `id`, `name`, `email`, `isAdmin`, `isActive` and `createdAt`. The password hash is never returned.

| Route                            | Access   | Request body                | Success                                                   |
| -------------------------------- | -------- | --------------------------- | --------------------------------------------------------- |
| `GET /health`                    | Public   | None                        | Unchanged                                                 |
| `POST /auth/login`               | Public   | `email`, `password`         | 200, Employee, sets cookie                                |
| `POST /auth/logout`              | Employee | None                        | 204, clears cookie                                        |
| `GET /auth/me`                   | Employee | None                        | 200, Employee                                             |
| `POST /employees`                | Admin    | `name`, `email`, `password` | 201, Employee                                             |
| `GET /employees`                 | Admin    | None                        | 200, array of all Employees sorted by name, no pagination |
| `POST /employees/:id/deactivate` | Admin    | None                        | 204, also when already inactive                           |
| `POST /employees/:id/activate`   | Admin    | None                        | 204, also when already active                             |
| `PUT /employees/:id/password`    | Admin    | `password`                  | 204                                                       |

- Activation keeps the previous password and does not restore sessions.
- An Admin can set any Employee's password, including their own. Setting their own ends their current session too.

Errors keep the existing format, an `error` object with `code` and `message`:

| Status | Code                     | When                                                    |
| ------ | ------------------------ | ------------------------------------------------------- |
| 400    | `VALIDATION_ERROR`       | Invalid fields or `id`, or a body that cannot be parsed |
| 401    | `UNAUTHENTICATED`        | Session missing, unknown or expired                     |
| 401    | `INVALID_CREDENTIALS`    | Unknown email, wrong password or deactivated Employee   |
| 403    | `FORBIDDEN`              | The route requires an Admin                             |
| 404    | `EMPLOYEE_NOT_FOUND`     | No Employee has this `id`                               |
| 409    | `EMAIL_TAKEN`            | Another Employee, active or not, has this email         |
| 409    | `CANNOT_DEACTIVATE_SELF` | An Admin tries to deactivate themselves                 |

The current error handler answers 500 to every error, including malformed JSON. It must answer 400 to body parsing errors.

### Command line

- `npm run admin:create` asks for name, email and a hidden password, applies the same validation as the API, and creates an Admin.
- If the email is taken or the input is invalid, it changes nothing and exits with an error.
- It is the only way to create an Admin. It needs migrations to be applied first.

### Configuration and dependencies

- A new variable, `COOKIE_SECURE`, accepts `true` or `false` and defaults to `false`. Any other value stops the server at startup, like other invalid configuration.
- No new packages. Reading one cookie from the request header does not justify a dependency.
- The README and the example environment file describe the new variable, command, routes and first-run steps.

## Testing Decisions

- A good test sends a request and checks the response, cookie or effect on later requests. It does not check internal calls or how code is split into modules.
- **Main seam: HTTP requests to the app**, built with an in-memory database. The health and error tests already work this way. Each test database gets the real migrations, which tests them too.
- **Setup**: tests create the first Admin through the same function that the command uses, then do everything else over HTTP. This covers the command's logic, including a taken email. The hidden terminal prompt is checked by hand.
- **Configuration**: `COOKIE_SECURE` is tested at the existing configuration seam.
- Expiry tests move the system date and do not wait.
- Two security properties are not visible over HTTP, so tests read the database directly: it contains neither the raw password nor the raw token.
- Required scenarios:
  - Deleting a session row makes its cookie stop working on the next request.
  - A session works just before seven days and fails after them, even when it was used in between.
  - A route that does not exist returns 401 without a session and 404 with one.
  - Every protected route returns 401 without a session, and every Admin route returns 403 for an Employee who is not an Admin.
  - The three causes of a failed login give identical responses.
  - Deactivation and a new password end all sessions of that Employee and nobody else's.
- Two existing tests check behavior that this spec changes and must be updated: the unknown-route test needs a session to get 404, and the configuration defaults test must include the new setting.

## Out of Scope

- **Rate limiting of login attempts.** Known limitation: login does not limit password guessing. This is a local learning API with no deployment. Revisit this before any deployment.
- Self-registration and invitations.
- An Employee changing their own password. The Admin who sets a password therefore knows it.
- Email verification and any sending of email.
- CORS. A future browser client on another port should proxy requests through its development server.
- Roles other than Admin.
- Creating Admins, or granting and removing Admin rights, through the API.
- Editing an Employee's name or email, and deleting Employees.

## Further Notes

- `COOKIE_SECURE` defaults to `false` so that the API works locally over HTTP without setup. It must be `true` when the API is served over HTTPS.
- Domain terms are defined in the glossary. The choice of sessions over JWT is recorded in ADR-0002.
