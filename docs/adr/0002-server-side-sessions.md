# Server-side sessions in the database instead of JWT

Employees authenticate with sessions stored in our SQLite database. After login, the server puts a random token in an `HttpOnly` cookie and stores only its SHA-256 hash. We chose this over JWT because deleting the session row must revoke access immediately, for example when an Admin deactivates an Employee.

A session lasts seven days from login and is never extended.

## Considered Options

- **JWT**: needs no database read per request, but a token stays valid until it expires. Immediate revocation would need a list of revoked tokens in the database, which removes that benefit.
- **Storing the raw token**: simpler to inspect, but a leaked database file or backup would contain working credentials.

## Consequences

- Every authenticated request reads the database. With a local SQLite file, this cost is small.
- An active Employee must log in again after seven days.
