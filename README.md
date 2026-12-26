# Inventory API

Inventory API for a small shop, built with TypeScript, Express, Drizzle and SQLite.

The project is currently a skeleton: it has no tables and no business endpoints, only `GET /health`.

## Requirements

- Node.js 24 or later

## Getting started

```sh
npm install
npm start
```

The server listens on <http://localhost:3000>. On first start it creates the database file and its directory.

## Configuration

Defaults work without any setup. To change them, copy `.env.example` to `.env`.

| Variable        | Default               | Description                      |
| --------------- | --------------------- | -------------------------------- |
| `PORT`          | `3000`                | HTTP port, from 1 to 65535       |
| `DATABASE_PATH` | `./data/inventory.db` | Path to the SQLite database file |

## Commands

| Command               | Description                                     |
| --------------------- | ----------------------------------------------- |
| `npm start`           | Start the server                                |
| `npm test`            | Run the tests                                   |
| `npm run typecheck`   | Check types                                     |
| `npm run lint`        | Check linting and formatting                    |
| `npm run format`      | Fix formatting and safe lint issues             |
| `npm run db:generate` | Generate a migration from `src/db/schema.ts`    |
| `npm run db:migrate`  | Apply pending migrations                        |

Migrations are never applied automatically: run `npm run db:migrate` yourself.

Node.js runs the TypeScript files directly, so there is no build step. Imports need the `.ts` extension, and syntax that Node.js cannot strip, such as `enum`, is not allowed.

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
- `src/db/`: database connection and Drizzle schema
- `docs/adr/`: architecture decisions
