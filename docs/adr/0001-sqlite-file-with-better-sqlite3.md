# SQLite in a file, accessed through better-sqlite3

The API serves one small store, so we keep all data in a single SQLite file and access it through Drizzle ORM with the `better-sqlite3` driver. This needs no database server, and a backup covers one database.

## Considered Options

- **`@libsql/client`**: asynchronous and ready for a hosted Turso database, which one store does not need.
- **`node:sqlite`**: removes a dependency, but when we decided, support appeared only in pre-release Drizzle versions.

## Consequences

- Queries are synchronous: a slow query blocks every other request in the process.
- SQLite allows one writer at a time, and the file must be on a local disk of the machine that runs the API. Running the API on several machines would require another database.
- Services call Drizzle directly and synchronously, so a move to an asynchronous driver changes the query code.
