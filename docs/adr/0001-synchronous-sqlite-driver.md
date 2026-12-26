# Use the synchronous better-sqlite3 driver

The API serves one small shop and keeps its data in a local SQLite file. We access it through Drizzle with `better-sqlite3`, whose calls are synchronous, because a local file needs no network round trips and synchronous queries and transactions are simpler to write and reason about.

## Considered Options

- **`@libsql/client`**: asynchronous and able to use a remote Turso database, which this project does not need.
- **`node:sqlite`**: built into Node.js, but supported only by Drizzle 1.0 pre-releases at the time of this decision; we use the stable 0.45 line.

## Consequences

- Each query blocks the Node.js event loop, so a slow query delays all other requests.
- Moving to an asynchronous driver or a remote database later means changing every call site that uses the database.
