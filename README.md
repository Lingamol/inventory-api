# Inventory API

Inventory API for a small shop, built with TypeScript, Express, Drizzle and SQLite.

The project is at an early stage: employees can log in and out, admins can manage employees, and every employee can create and list products. Stock, receipts and issues are not available yet.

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

| Variable        | Default               | Description                                                |
| --------------- | --------------------- | ---------------------------------------------------------- |
| `PORT`          | `3000`                | HTTP port, from 1 to 65535                                 |
| `DATABASE_PATH` | `./data/inventory.db` | Path to the SQLite database file                           |
| `COOKIE_SECURE` | `true`                | `true` or `false`: send the session cookie only over HTTPS |

With `COOKIE_SECURE=true`, clients do not send the session cookie over plain HTTP. Some browsers make an exception for `localhost`, others do not. Set it to `false` for a local network without HTTPS, or if login does not last during local development.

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

Every request needs a session, except `GET /health` and `POST /auth/login`. This includes unknown routes and any endpoint added later. Without a valid session the response is `401` with the code `UNAUTHENTICATED`.

Every employee has one role, `admin` or `storekeeper`. An endpoint is open to both roles unless it is marked as admins only. There, a storekeeper gets `403` with the code `FORBIDDEN`.

A session starts at login and ends at logout, or seven days after login. It also ends when the employee is deactivated, changes their password on another client, or gets a new password from an admin. Using it does not extend it. The client keeps it in the `session` cookie.

### `GET /health`

Checks that the server runs and can read its database.

- `200` with `{"status":"ok"}`
- `503` with `{"status":"error"}` when the database cannot be read

### `POST /auth/login`

Logs an employee in. The username works in any letter case.

```json
{ "username": "olena", "password": "correct horse battery" }
```

- `200` with the employee, and sets the `session` cookie:

  ```json
  { "id": 1, "username": "olena", "role": "admin", "active": true }
  ```

- `401` with the code `INVALID_CREDENTIALS` when the username is unknown, the password is wrong or the employee is deactivated
- `429` with the code `TOO_MANY_ATTEMPTS` when the username has too many failed logins. The `Retry-After` header says how many seconds to wait.

After five failed logins for one username within 15 minutes, every further login for it is refused until 15 minutes have passed since the fifth failure, even with the correct password. Letter case does not matter, and usernames that do not exist are limited in the same way. A wrong current password in [`PUT /auth/password`](#put-authpassword) counts as a failed login too. A successful login or password change clears the count, and so does a [password reset by an admin](#put-employeesidpassword). Existing sessions keep working. The count is kept in memory, so it is lost when the server restarts.

### `GET /auth/me`

- `200` with the logged-in employee, in the same format as login

### `POST /auth/logout`

- `204`. Ends the current session and clears the cookie. Sessions on other clients keep working.

### `PUT /auth/password`

Changes the password of the logged-in employee. The new password has 12 to 128 characters, with no other rules.

```json
{
  "currentPassword": "correct horse battery",
  "newPassword": "a brand new passphrase"
}
```

- `204`. The current session keeps working, and the employee's sessions on other clients end.
- `400` with the code `VALIDATION_ERROR` when a field is missing or unknown, or the new password breaks the rules
- `401` with the code `INVALID_CREDENTIALS` when the current password is wrong. The current session keeps working.
- `401` with the code `UNAUTHENTICATED` when there is no valid session, or it ends before the change is saved
- `429` with the code `TOO_MANY_ATTEMPTS` when the username has too many failed attempts, with the same limit and `Retry-After` header as [login](#post-authlogin)

Unless the response is `204`, the password stays the same.

### `POST /employees`

Admins only. Creates an active employee, who can log in right away. The role is `admin` or `storekeeper`. The username and password follow the same rules as in [Creating an admin](#creating-an-admin).

```json
{ "username": "taras", "password": "initial password", "role": "storekeeper" }
```

- `201` with the new employee:

  ```json
  { "id": 2, "username": "taras", "role": "storekeeper", "active": true }
  ```

- `409` with the code `USERNAME_TAKEN` when the username exists in any letter case, including on a deactivated employee
- `403` with the code `FORBIDDEN` when the admin who sent the request is demoted before the employee is saved
- `401` with the code `UNAUTHENTICATED` when that admin is deactivated or their session ends before the employee is saved

Unless the response is `201`, nothing is created.

### `GET /employees`

Admins only.

- `200` with an array of all employees, including deactivated ones, ordered by username. Each has the same format as above.

### `PATCH /employees/:id`

Admins only. Changes the employee's role, deactivates them or activates them again. Send `role`, `active` or both.

```json
{ "role": "admin", "active": false }
```

- `200` with the changed employee, in the same format as above
- `404` with the code `EMPLOYEE_NOT_FOUND` when no employee has this id
- `409` with the code `LAST_ADMIN` when the change would leave no active admin. Nothing is changed.

A new role applies from the employee's next request, without a new login. Deactivation ends all of the employee's sessions immediately, and they can no longer log in. They stay in the list and their username stays taken. After activation they log in with the same password; their old sessions stay ended.

Admins can also change themselves, as long as another active admin remains.

### `PUT /employees/:id/password`

Admins only. Sets a new password for an employee who has forgotten theirs. The password has 12 to 128 characters, with no other rules.

```json
{ "password": "a brand new passphrase" }
```

- `204`. All of the employee's sessions end, and they can log in with the new password immediately, even if their username was locked by failed logins.
- `400` with the code `VALIDATION_ERROR` when the id is invalid, the password is missing or breaks the rules, or there is an unknown field
- `404` with the code `EMPLOYEE_NOT_FOUND` when no employee has this id
- `403` with the code `FORBIDDEN` when the admin who sent the request is demoted before the password is saved
- `401` with the code `UNAUTHENTICATED` when that admin is deactivated or their session ends before the password is saved

Unless the response is `204`, the password stays the same.

A deactivated employee stays deactivated. Admins who reset their own password this way are logged out too. To stay logged in, use [`PUT /auth/password`](#put-authpassword).

### `POST /products`

Creates an active product.

```json
{ "sku": "tea-1", "name": "Green tea", "unit": "pcs" }
```

- The SKU has 1 to 32 characters from `A-Z`, `0-9`, `.`, `_`, `-` and `/`. Small letters are converted to upper case.
- The name has 1 to 200 characters. Its letters must be from the Latin script, accented ones included. Digits, punctuation and symbols are allowed. Several products may have the same name.
- The unit is `pcs`, `kg`, `g`, `l`, `ml` or `m`.

Spaces at both ends of the SKU and the name are removed before the checks.

- `201` with the new product:

  ```json
  { "id": 1, "sku": "TEA-1", "name": "Green tea", "unit": "pcs", "active": true }
  ```

- `400` with the code `VALIDATION_ERROR` when a field is missing, unknown or breaks the rules
- `409` with the code `SKU_TAKEN` when the SKU exists in any letter case, including on a deactivated product

Unless the response is `201`, nothing is created.

### `GET /products`

- `200` with an array of all products, including deactivated ones. Each has the same format as above. They are in English alphabetical order by name without regard to letter case, then ordered by id.

### Errors

Other errors use one JSON format:

```json
{ "error": { "code": "NOT_FOUND", "message": "Route not found" } }
```

| Status | Code                  | When                                                          |
| ------ | --------------------- | ------------------------------------------------------------- |
| `400`  | `VALIDATION_ERROR`    | Malformed JSON, or a missing, unknown or invalid field or id  |
| `401`  | `UNAUTHENTICATED`     | No valid session                                              |
| `401`  | `INVALID_CREDENTIALS` | Login failed, or the current password is wrong                |
| `403`  | `FORBIDDEN`           | A storekeeper calls an endpoint for admins only               |
| `404`  | `NOT_FOUND`           | Unknown route, with a valid session                           |
| `404`  | `EMPLOYEE_NOT_FOUND`  | No employee with this id                                      |
| `409`  | `USERNAME_TAKEN`      | The username of a new employee exists already                 |
| `409`  | `LAST_ADMIN`          | The change would leave no active admin                        |
| `409`  | `SKU_TAKEN`           | The SKU of a new product exists already                       |
| `413`  | `PAYLOAD_TOO_LARGE`   | The request body is too large                                 |
| `429`  | `TOO_MANY_ATTEMPTS`   | Too many failed logins or wrong current passwords             |
| `500`  | `INTERNAL_ERROR`      | Unexpected error                                              |

## Project structure

- `src/server.ts`: opens the database and the port
- `src/app.ts`: builds the Express app from a database connection and settings
- `src/auth/`: login, the login attempt limit, logout, changing one's own password, sessions, the check that protects every route and the check for admins
- `src/health/`: one folder per feature, with its tests
- `src/employees/`: creating, listing and changing employees, resetting their passwords, username and password rules, and the admin creation command
- `src/products/`: creating and listing products, and the rules for SKUs, names and units
- `src/db/`: database connection and Drizzle schema
- `docs/adr/`: architecture decisions
