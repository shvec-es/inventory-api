# Inventory API

Inventory API for a small store. This is the project skeleton: it has a health check and no business logic yet.

Stack: TypeScript, Node.js, Express, Drizzle ORM, SQLite, Zod.

## Getting started

Requires Node.js 24 or later.

```sh
npm install
npm run dev
curl http://localhost:3000/health
```

## Configuration

The defaults work without any setup. To change them, copy `.env.example` to `.env`. An invalid value stops the server at startup.

| Variable        | Default               | Meaning                                                      |
| --------------- | --------------------- | ------------------------------------------------------------ |
| `PORT`          | `3000`                | HTTP port, 1 to 65535                                        |
| `DATABASE_PATH` | `./data/inventory.db` | SQLite file; it and its parent folder are created if missing |

## Commands

| Command               | Purpose                                               |
| --------------------- | ----------------------------------------------------- |
| `npm run dev`         | Start the server and restart it on changes            |
| `npm run build`       | Compile to `dist/`                                    |
| `npm start`           | Run the compiled server                               |
| `npm test`            | Run the tests                                         |
| `npm run typecheck`   | Check types                                           |
| `npm run lint`        | Check linting and formatting                          |
| `npm run format`      | Fix formatting and safe lint problems                 |
| `npm run db:generate` | Create a migration from changes in `src/db/schema.ts` |
| `npm run db:migrate`  | Apply migrations; the server never does this itself   |

## API

`GET /health` runs a test query against the database.

- `200 {"status":"ok"}`: the server and the database work.
- `503 {"status":"error"}`: the database is unavailable.

Other errors use one format: `{"error":{"code":"NOT_FOUND","message":"Route not found"}}`.

## Structure

```
src/
  routes/       URL to controller mapping
  controllers/  HTTP requests and responses
  services/     Logic and database queries
  middleware/   Shared request and error handling
  db/           Connection, schema and migration runner
  config.ts     Environment variables
  app.ts        Builds the Express app
  server.ts     Starts the server
tests/          Automated tests
drizzle/        Generated migrations
```

Decisions are recorded in `docs/adr/`.
