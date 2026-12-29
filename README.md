# Inventory API

Inventory API for a small store. So far it has a health check, login and logout for Employees, registering, listing, deactivating and activating Employees, setting their passwords, creating, changing and listing Products with their Stock, recording Receipts and Write-offs, showing the history of Movements, and a command that creates Admins.

Stack: TypeScript, Node.js, Express, Drizzle ORM, SQLite, Zod.

## Getting started

Requires Node.js 24 or later.

```sh
npm install
npm run db:migrate
```

Then create the first Admin. The command needs the migrations to be applied first, and it asks for each value:

```sh
npm run admin:create
```

Start the server, and check it from another terminal:

```sh
npm run dev
curl http://localhost:3000/health
```

## Creating an Admin

`npm run admin:create` asks for a name, an email and a password, and creates an active Admin. Use it for the first Admin and for any later one. It is the only way to create an Admin.

- It needs an interactive terminal. The password is hidden while you type it, and the command accepts no arguments.
- The name has 1 to 100 characters and the password has 12 to 128.
- If the email is taken, in any letter case, or a value is invalid, the command changes nothing and exits with an error.

### If the only Admin forgets their password

1. Run `npm run admin:create` and create another Admin with a different email.
2. Log in as the new Admin.
3. Find the first Admin's `id` with `GET /employees`.
4. Set a new password for them with `PUT /employees/:id/password`.

The first Admin can then log in, and can deactivate the extra Admin if it is no longer needed.

## Configuration

The defaults work without any setup. To change them, copy `.env.example` to `.env`. An invalid value stops the server at startup.

| Variable        | Default               | Meaning                                                      |
| --------------- | --------------------- | ------------------------------------------------------------ |
| `PORT`          | `3000`                | HTTP port, 1 to 65535                                        |
| `DATABASE_PATH` | `./data/inventory.db` | SQLite file; it and its parent folder are created if missing |
| `COOKIE_SECURE` | `false`               | `true` or `false`; must be `true` when served over HTTPS     |

## Commands

| Command                | Purpose                                               |
| ---------------------- | ----------------------------------------------------- |
| `npm run dev`          | Start the server and restart it on changes            |
| `npm run build`        | Compile to `dist/`                                    |
| `npm start`            | Run the compiled server                               |
| `npm test`             | Run the tests                                         |
| `npm run typecheck`    | Check types                                           |
| `npm run lint`         | Check linting and formatting                          |
| `npm run format`       | Fix formatting and safe lint problems                 |
| `npm run db:generate`  | Create a migration from changes in `src/db/schema.ts` |
| `npm run db:migrate`   | Apply migrations; the server never does this itself   |
| `npm run admin:create` | Create an Admin; see above                            |

## API

Every route requires a session, except `GET /health` and `POST /auth/login`. This includes routes that do not exist: without a session they return 401, not 404. In `src/app.ts`, a route is protected if it is registered after `requireSession`.

Without a valid session, a protected route returns `401` with the code `UNAUTHENTICATED`.

The `/employees` routes below also require an Admin. For any other Employee they return `403` with the code `FORBIDDEN`, even if the request data is invalid. The one exception is an `id` with broken percent-encoding, such as `%`: Express rejects it before the Admin check, so the response is `400`. In `src/routes/employee.routes.ts`, each route needs `requireAdmin`.

Any Employee can read Products and their Movements, and record Receipts and Write-offs. Only an Admin can create or change Products; for any other Employee, `POST /products` and `PATCH /products/:id` return the same `403`, also before they check the data, with the same exception for a broken `id`.

### `GET /health`

Runs a test query against the database.

- `200 {"status":"ok"}`: the server and the database work.
- `503 {"status":"error"}`: the database is unavailable.

### `POST /auth/login`

Takes a JSON body with `email` and `password`. The case of the email does not matter.

- `200`: returns the Employee and sets the `session` cookie. The session lasts seven days and using it does not extend it. An Employee can have several sessions at once. If the request comes with a session cookie, the new session replaces that one; sessions on other devices stay. Login also deletes all expired sessions from the database.
- `400 VALIDATION_ERROR`: the body is not valid JSON, or a field is missing, invalid or unknown.
- `401 INVALID_CREDENTIALS`: the email or the password is wrong, or the Employee is deactivated. The response does not say which. The session that came with the request stays.

An Employee looks like this:

```json
{
  "id": 1,
  "name": "Olena Koval",
  "email": "olena@example.com",
  "isAdmin": true,
  "isActive": true,
  "createdAt": "2026-03-01T10:00:00.000Z"
}
```

### `POST /auth/logout`

Takes no body. Ends the current session and clears the `session` cookie. Sessions on other devices stay.

- `204`: the session is deleted, so its token no longer works.
- `401 UNAUTHENTICATED`: there is no valid session.

### `GET /auth/me`

Returns `200` with the signed-in Employee.

To try it with curl, save the cookie at login and send it later. The first command reads the JSON body from the terminal, so the password stays out of the shell history: type `{"email":"...","password":"..."}`, press Enter, then Ctrl+D.

```sh
curl -c /tmp/inventory-cookies.txt -H 'Content-Type: application/json' \
  -d @- http://localhost:3000/auth/login
curl -b /tmp/inventory-cookies.txt http://localhost:3000/auth/me
curl -b /tmp/inventory-cookies.txt -c /tmp/inventory-cookies.txt \
  -X POST http://localhost:3000/auth/logout
```

### `POST /employees`

Registers an Employee. Only an Admin can use it. Takes a JSON body with `name`, `email` and `password`, the initial password. The name has 1 to 100 characters and the password has 12 to 128.

- `201`: returns the new Employee, who is active, is not an Admin and can log in.
- `400 VALIDATION_ERROR`: the body is not valid JSON, or a field is missing, invalid or unknown. `isAdmin` is an unknown field here; only `npm run admin:create` creates an Admin.
- `409 EMAIL_TAKEN`: another Employee, active or not, has this email in any letter case.

### `GET /employees`

Returns `200` with an array of all Employees, including deactivated ones. Only an Admin can use it. The array is sorted by name in Ukrainian alphabetical order and has no pagination.

### `POST /employees/:id/deactivate`

Removes an Employee's access immediately and ends all their sessions. Only an Admin can use it. Takes no body. The Employee stays in the list with `isActive` set to `false`, and their email stays taken.

- `204`: the Employee is inactive, also if they already were.
- `400 VALIDATION_ERROR`: the `id` is not a positive integer.
- `404 EMPLOYEE_NOT_FOUND`: no Employee has this `id`.
- `409 CANNOT_DEACTIVATE_SELF`: Admins can deactivate each other but not themselves, so at least one active Admin always remains.

### `POST /employees/:id/activate`

Gives a deactivated Employee access again. Only an Admin can use it. Takes no body. The Employee logs in with the password they had, or with a new one if an Admin set it in the meantime; their old sessions do not come back.

- `204`: the Employee is active, also if they already were.
- `400 VALIDATION_ERROR`: the `id` is not a positive integer.
- `404 EMPLOYEE_NOT_FOUND`: no Employee has this `id`.

### `PUT /employees/:id/password`

Sets a new password for an Employee and ends all their sessions. Only an Admin can use it. Takes a JSON body with `password`, which has 12 to 128 characters. Admins can also set another Admin's password or their own; setting their own ends their current session too, so they must log in again.

- `204`: the new password works and the old one does not. A deactivated Employee stays inactive.
- `400 VALIDATION_ERROR`: the `id` is not a positive integer, the body is not valid JSON, the password is missing or invalid, or there is an unknown field. The old password and sessions keep working.
- `404 EMPLOYEE_NOT_FOUND`: no Employee has this `id`.

### `POST /products`

Creates a Product. Only an Admin can use it. Takes a JSON body with three required fields:

- `name`: 1 to 100 characters. Several Products can have the same name.
- `sku`: 1 to 50 characters. It is stored in upper case, and no two Products can share it.
- `unit`: `pcs`, `kg`, `l` or `m`.

Responses:

- `201`: returns the new Product, with a `stock` of 0.
- `400 VALIDATION_ERROR`: the body is not valid JSON, or a field is missing, invalid or unknown.
- `409 SKU_TAKEN`: another Product has this SKU in any letter case.

A Product looks like this:

```json
{
  "id": 1,
  "name": "Цукор",
  "sku": "SUGAR-1",
  "unit": "kg",
  "stock": 12.5,
  "createdAt": "2026-12-29T10:00:00.000Z"
}
```

`stock` is the quantity in the warehouse now, in the Product's Unit. It is computed from the Product's Movements and is 0 if there are none.

### `GET /products`

Returns `200` with an array of all Products. Any Employee can use it. The array is sorted by name in Ukrainian alphabetical order and has no pagination.

### `GET /products/:id`

Returns one Product. Any Employee can use it.

- `200`: returns the Product.
- `400 VALIDATION_ERROR`: the `id` is not a positive integer.
- `404 PRODUCT_NOT_FOUND`: no Product has this `id`.

### `PATCH /products/:id`

Changes a Product. Only an Admin can use it. Takes a JSON body with at least one of `name`, `sku` and `unit`, with the same rules as in `POST /products`. Fields that are not sent stay the same, and so does the Stock.

The Unit is locked after the first Movement, even if the Stock is 0 again, so that recorded quantities keep their meaning.

- `200`: returns the changed Product. Sending the current values, including the Product's own SKU in any letter case or its current Unit, is not an error.
- `400 VALIDATION_ERROR`: the `id` is not a positive integer, the body is not valid JSON or has no fields, or a field is invalid or unknown.
- `404 PRODUCT_NOT_FOUND`: no Product has this `id`.
- `409 SKU_TAKEN`: another Product has this SKU in any letter case.
- `409 UNIT_LOCKED`: the Unit would change, but the Product has Movements.

If any field is rejected, nothing changes.

### `POST /products/:id/receipts`

Records a Receipt, which adds a quantity to the Product's Stock. Any Employee can use it. Takes a JSON body:

- `quantity`: required. A number greater than 0 and at most 1,000,000, with at most 3 decimal places. It must be whole if the Unit is `pcs`.
- `comment`: optional, 1 to 500 characters.

The Employee comes from the session and the time from the server, so the body cannot contain them.

Responses:

- `201`: returns the recorded Movement.
- `400 VALIDATION_ERROR`: the `id` is not a positive integer, the body is not valid JSON, or a field is missing, invalid or unknown.
- `404 PRODUCT_NOT_FOUND`: no Product has this `id`.

A Movement looks like this. `comment` is `null` if there is none:

```json
{
  "id": 1,
  "type": "receipt",
  "quantity": 12.5,
  "comment": "From the supplier",
  "createdAt": "2026-12-29T10:05:00.000Z",
  "employee": { "id": 2, "name": "Taras Bondar" }
}
```

### `POST /products/:id/write-offs`

Records a Write-off, which takes a quantity from the Product's Stock. Any Employee can use it. It takes the same JSON body as a Receipt, with the same rules.

- `201`: returns the recorded Movement, with the `type` `write-off`.
- `400 VALIDATION_ERROR`: the `id` is not a positive integer, the body is not valid JSON, or a field is missing, invalid or unknown.
- `404 PRODUCT_NOT_FOUND`: no Product has this `id`.
- `409 INSUFFICIENT_STOCK`: the quantity is larger than the Stock. The message contains the current Stock, and nothing is recorded. Writing off exactly the whole Stock is allowed.

### `GET /products/:id/movements`

Returns the history of one Product: its Receipts and Write-offs, the newest first. Any Employee can use it. A rejected Write-off is not in the history. A Movement keeps its Employee even after that Employee is deactivated.

Query parameters, both optional:

- `limit`: how many Movements to return, 1 to 200. The default is 50.
- `before`: a positive integer. Only Movements with a smaller `id` are returned.

To load older Movements, send the `id` of the last Movement you received as `before`, for example `GET /products/1/movements?limit=50&before=120`. An empty array means that there are no more.

- `200`: returns an array of Movements. It is empty if the Product has none.
- `400 VALIDATION_ERROR`: the `id` is not a positive integer, or a query parameter is invalid or unknown.
- `404 PRODUCT_NOT_FOUND`: no Product has this `id`.

### Correcting a mistake

Movements cannot be changed or deleted. To correct a mistake, record an opposite Movement and explain it in the `comment`: a Write-off corrects a Receipt that was too large, and a Receipt corrects a Write-off that was too large. For example, if you recorded a Receipt of 15 instead of 10, record a Write-off of 5.

A Receipt that was too large can be corrected only up to the current Stock.

### Errors

Errors use one format, except for the health check: `{"error":{"code":"NOT_FOUND","message":"Route not found"}}`.

## Structure

```
src/
  routes/            URL to controller mapping
  controllers/       HTTP requests and responses
  services/          Logic and database queries
  middleware/        Shared request and error handling
  db/                Connection, schema and migration runner
  config.ts          Environment variables
  app.ts             Builds the Express app
  api-error.ts       Error that is sent to the client as is
  session-cookie.ts  Sets, reads and clears the session cookie
  server.ts          Starts the server
  create-admin.ts    Command that creates an Admin
tests/               Automated tests
drizzle/             Generated migrations
```

Decisions are recorded in `docs/adr/`.
