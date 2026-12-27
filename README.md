# Inventory API

Inventory API for a small store. So far it has a health check and a command that creates Admins.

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

## Configuration

The defaults work without any setup. To change them, copy `.env.example` to `.env`. An invalid value stops the server at startup.

| Variable        | Default               | Meaning                                                      |
| --------------- | --------------------- | ------------------------------------------------------------ |
| `PORT`          | `3000`                | HTTP port, 1 to 65535                                        |
| `DATABASE_PATH` | `./data/inventory.db` | SQLite file; it and its parent folder are created if missing |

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

`GET /health` runs a test query against the database.

- `200 {"status":"ok"}`: the server and the database work.
- `503 {"status":"error"}`: the database is unavailable.

Other errors use one format: `{"error":{"code":"NOT_FOUND","message":"Route not found"}}`.

## Structure

```
src/
  routes/          URL to controller mapping
  controllers/     HTTP requests and responses
  services/        Logic and database queries
  middleware/      Shared request and error handling
  db/              Connection, schema and migration runner
  config.ts        Environment variables
  app.ts           Builds the Express app
  server.ts        Starts the server
  create-admin.ts  Command that creates an Admin
tests/             Automated tests
drizzle/           Generated migrations
```

Decisions are recorded in `docs/adr/`.
