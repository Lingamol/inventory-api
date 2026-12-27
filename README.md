# Inventory API

Inventory API for a small shop, built with TypeScript, Express, Drizzle and SQLite.

The project is at an early stage: it stores employees, but its only endpoint is `GET /health`.

## Requirements

- Node.js 24 or later

## Getting started

```sh
npm install
npm run db:migrate
npm run admin:create
npm start
```

1. `npm run db:migrate` creates the database file, its directory and the tables.
2. `npm run admin:create` creates the first admin. See [Creating an admin](#creating-an-admin).
3. `npm start` starts the server on <http://localhost:3000>.

## Configuration

Defaults work without any setup. To change them, copy `.env.example` to `.env`.

| Variable        | Default               | Description                      |
| --------------- | --------------------- | -------------------------------- |
| `PORT`          | `3000`                | HTTP port, from 1 to 65535       |
| `DATABASE_PATH` | `./data/inventory.db` | Path to the SQLite database file |

## Commands

| Command                | Description                                  |
| ---------------------- | -------------------------------------------- |
| `npm start`            | Start the server                             |
| `npm test`             | Run the tests                                |
| `npm run typecheck`    | Check types                                  |
| `npm run lint`         | Check linting and formatting                 |
| `npm run format`       | Fix formatting and safe lint issues          |
| `npm run db:generate`  | Generate a migration from `src/db/schema.ts` |
| `npm run db:migrate`   | Apply pending migrations                     |
| `npm run admin:create` | Create an admin                              |

Migrations are never applied automatically: run `npm run db:migrate` yourself.

Node.js runs the TypeScript files directly, so there is no build step. Imports need the `.ts` extension, and syntax that Node.js cannot strip, such as `enum`, is not allowed.

## Creating an admin

`npm run admin:create` asks for a username and for a password, entered twice. The password is not shown while you type. The command needs an interactive terminal, and the password cannot be passed as an argument or environment variable.

- The username has 3 to 32 characters from `a-z`, `0-9`, `.`, `_` and `-`. Capital letters are converted to lower case.
- The password has 12 to 128 characters, with no other rules.

Run the command again to create another admin. It never changes an existing employee: a taken username is refused. When it cannot create the admin, it prints the reason and exits with a non-zero code.

## Endpoints

### `GET /health`

Checks that the server runs and can read its database.

- `200` with `{"status":"ok"}`
- `503` with `{"status":"error"}` when the database cannot be read

### Errors

Other errors use one JSON format:

```json
{ "error": { "code": "NOT_FOUND", "message": "Route not found" } }
```

## Project structure

- `src/server.ts`: opens the database and the port
- `src/app.ts`: builds the Express app from a database connection
- `src/health/`: one folder per feature, with its tests
- `src/employees/`: employees, username and password rules, and the admin creation command
- `src/db/`: database connection and Drizzle schema
- `docs/adr/`: architecture decisions
