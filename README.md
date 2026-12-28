# Inventory API

Inventory API for a small shop, built with TypeScript, Express, Drizzle and SQLite.

The project is at an early stage: employees can log in and out, admins can manage employees, and every employee can create and change products, record and cancel receipts and issues, and see the stock and the history of each product.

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
- The name has 1 to 200 characters. Its letters must be from the Latin script, accented ones included. Digits, punctuation and symbols are allowed. An unpaired surrogate, such as `\ud800` alone, is refused. Several products may have the same name.
- The unit is `pcs`, `kg`, `g`, `l`, `ml` or `m`.

Spaces at both ends of the SKU and the name are removed before the checks.

- `201` with the new product:

  ```json
  { "id": 1, "sku": "TEA-1", "name": "Green tea", "unit": "pcs", "active": true, "stock": 0 }
  ```

  `stock` is the quantity that the inventory holds now, in the product's unit. It is calculated from the recorded documents.

- `400` with the code `VALIDATION_ERROR` when a field is missing, unknown or breaks the rules
- `409` with the code `SKU_TAKEN` when the SKU exists in any letter case, including on a deactivated product

Unless the response is `201`, nothing is created.

### `GET /products`

- `200` with an array of all products, including deactivated ones. Each has the same format as above. They are in English alphabetical order by name without regard to letter case, then ordered by id.

### `PATCH /products/:id`

Corrects a product, deactivates it or activates it again. Send one or more of `sku`, `name`, `unit` and `active`.

```json
{ "name": "Green tea, 100 g", "active": false }
```

The SKU, the name and the unit follow the same rules as for a [new product](#post-products).

- `200` with the changed product, in the same format as above
- `400` with the code `VALIDATION_ERROR` when the id is invalid, there is no field, or a field is unknown or breaks the rules
- `404` with the code `PRODUCT_NOT_FOUND` when no product has this id
- `409` with the code `SKU_TAKEN` when another product has the SKU in any letter case, even if that product is deactivated
- `409` with the code `UNIT_LOCKED` when the unit would change on a product that has movements. Movements of cancelled documents count as well. Sending the current unit is accepted.
- `409` with the code `PRODUCT_HAS_STOCK` when a product with stock would be deactivated

Unless the response is `200`, nothing is changed, even if only one of several fields is refused.

The name and the SKU can change at any time, also on a deactivated product. Existing documents then show the new ones.

A deactivated product stays in the list and its SKU stays taken. New receipts and issues with it are refused, and so is the cancellation of a document that contains it, until it is activated again.

### `GET /products/:id/movements`

Shows the history of a product: its movements, newest first. Movements of cancelled documents are included.

- `limit` is the highest number of movements to return, from 1 to 200. The default is 50.
- `before` is the id of a movement. Only movements with a smaller id are returned.

The response is:

- `200` with an array of movements. Each has the document it belongs to, in the same format as in [`POST /receipts`](#post-receipts) but without `lines`:

  ```json
  [
    {
      "id": 1,
      "quantity": 10,
      "document": {
        "id": 1,
        "kind": "receipt",
        "reason": "supplier_delivery",
        "documentNumber": "INV-1",
        "documentDate": "2026-01-15",
        "note": "Two boxes",
        "recordedBy": { "id": 2, "username": "taras" },
        "recordedAt": "2026-01-16T09:30:00.000Z",
        "cancelledBy": null,
        "cancelledAt": null
      }
    }
  ]
  ```

  Quantities are positive: the `kind` of the document says whether the product entered or left the inventory. The array is empty when the product has no movements.

- `400` with the code `VALIDATION_ERROR` when the id, `limit` or `before` is invalid
- `404` with the code `PRODUCT_NOT_FOUND` when no product has this id

To load a long history in parts, send the first request without `before`. Then send the id of the last movement you received as `before`, for example `GET /products/1/movements?limit=50&before=120`. An array shorter than `limit` is the last part.

### `POST /receipts`

Records products that enter the inventory and adds them to the stock. A receipt is a document with one or more lines, and it is saved whole or not at all.

The request needs an `Idempotency-Key` header with a UUID made by the client:

```http
Idempotency-Key: 3f2b8c1e-7d4a-4e9b-a1c5-6d8e9f0a1b2c
```

```json
{
  "reason": "supplier_delivery",
  "documentNumber": "inv-1",
  "documentDate": "2026-01-15",
  "note": "Two boxes",
  "lines": [{ "productId": 1, "quantity": 10 }]
}
```

- The reason is `supplier_delivery`, `customer_return`, `stocktake_surplus`, `opening_stock` or `other`.
- The document number is the number on the paper that confirms the receipt. It has 1 to 64 characters from `A-Z`, `0-9`, `.`, `_`, `-` and `/`. Small letters are converted to upper case.
- The document date is the date on that paper, as `YYYY-MM-DD`. It cannot be later than today in the server's local time zone. It is information only: stock changes when the receipt is recorded.
- The note has up to 500 characters, and its letters must be from the Latin script, as in a product name. It is optional, except with the reason `other`.
- There are 1 to 200 lines, each with another product.
- A quantity is greater than 0 and at most 1,000,000. It is a whole number for `pcs` and has up to three decimal places for other units. Other quantities are refused, not rounded.
- `confirmDuplicate` is optional, `true` or `false`. See [Duplicate papers](#duplicate-papers).

Spaces at both ends of the document number and the note are removed before the checks.

- `201` with the new document:

  ```json
  {
    "id": 1,
    "kind": "receipt",
    "reason": "supplier_delivery",
    "documentNumber": "INV-1",
    "documentDate": "2026-01-15",
    "note": "Two boxes",
    "recordedBy": { "id": 2, "username": "taras" },
    "recordedAt": "2026-01-16T09:30:00.000Z",
    "cancelledBy": null,
    "cancelledAt": null,
    "lines": [
      {
        "movementId": 1,
        "product": { "id": 1, "sku": "TEA-1", "name": "Green tea", "unit": "pcs" },
        "quantity": 10
      }
    ]
  }
  ```

- `200` with the existing document when the same employee has already sent the same data with this key. Nothing is recorded again.
- `400` with the code `VALIDATION_ERROR` when the key is missing or is not a UUID, a field is missing, unknown or breaks the rules, or the product's unit does not allow the quantity
- `404` with the code `PRODUCT_NOT_FOUND` when a product in a line does not exist
- `409` with the code `PRODUCT_DEACTIVATED` when a product in a line is deactivated. The message names the SKUs of all such products.
- `409` with the code `IDEMPOTENCY_KEY_REUSED` when the key belongs to a document with other data or from another employee
- `409` with the code `DUPLICATE_DOCUMENT` when the same paper has been recorded already and the duplicate is not confirmed. The message names the id of the existing document.

Unless the response is `201`, nothing is recorded.

Make a new key for each new document, and keep the key when you send a request again, for example after a lost connection. The letter case of the key does not matter. A failed request does not use up its key.

#### Duplicate papers

A new receipt is refused when a receipt that is not cancelled has the same reason, document number and document date. A new issue with a document number is compared with issues in the same way. This applies even if the key is new and another employee recorded it. The letter case of the document number does not matter, and the lines and the note are not compared.

If it only looks like a duplicate, for example because two suppliers use the same number on the same date, send the request again with `"confirmDuplicate": true`. The key may stay the same. The confirmation skips only this check, and it is not part of the data compared for a repeated request.

### `POST /issues`

Records products that leave the inventory and subtracts them from the stock. An issue is a document like a receipt, and it is saved whole or not at all. The request needs an `Idempotency-Key` header, which works as for [receipts](#post-receipts). A key belongs to one document, across receipts and issues.

```json
{
  "reason": "damage",
  "note": "Broken in the shop",
  "lines": [{ "productId": 1, "quantity": 2 }]
}
```

- The reason is `sale`, `damage`, `expiry`, `loss`, `supplier_return`, `internal_use` or `other`.
- `documentNumber` and `documentDate` are optional, but one cannot be sent without the other. An issue without them is never refused as a [duplicate paper](#duplicate-papers), so only its key protects it from being recorded twice.
- The other fields, and the rules for all fields, are the same as for receipts.

The response is:

- `201` with the new document, in the same format as for a receipt. Its `kind` is `issue`, and `documentNumber` and `documentDate` are `null` when they were not sent. Quantities are positive.
- `200`, `400`, `404` or `409` in the same cases as for a receipt. A repeated request gets `200` even when the first one used up the stock.
- `409` with the code `INSUFFICIENT_STOCK` when the issue takes more than the stock. The message names the SKUs of all products that do not have enough.

Unless the response is `201`, nothing is recorded.

### `GET /documents/:id`

- `200` with the document, in the same format as above
- `400` with the code `VALIDATION_ERROR` when the id is invalid
- `404` with the code `DOCUMENT_NOT_FOUND` when no document has this id

### `POST /documents/:id/cancellation`

Cancels a receipt or an issue that was recorded by mistake. Any employee can cancel any document, whatever its age. The request has no body.

- `200` with the cancelled document, in the same format as above. `cancelledBy` has the `id` and `username` of the employee who cancelled it, and `cancelledAt` is the time.
- `400` with the code `VALIDATION_ERROR` when the id is invalid
- `404` with the code `DOCUMENT_NOT_FOUND` when no document has this id
- `409` with the code `DOCUMENT_ALREADY_CANCELLED` when the document has been cancelled before. The first employee and time stay.
- `409` with the code `PRODUCT_DEACTIVATED` when the document contains a deactivated product. The message names the SKUs of all such products. Activate them first.
- `409` with the code `INSUFFICIENT_STOCK` when the cancellation would make the stock of any product negative, for example because products of a receipt have already been issued. The message names the SKUs of these products.

Unless the response is `200`, nothing is changed.

The movements of a cancelled document no longer count towards the stock: a cancelled issue returns its quantities, and a cancelled receipt removes them. The document stays on record and cannot be restored. To correct a mistake, cancel the document and record the right one with a new key. It can have the same document number and date without `confirmDuplicate`. A repeated request with the key of a cancelled document returns the cancelled document and records nothing.

### Errors

Other errors use one JSON format:

```json
{ "error": { "code": "NOT_FOUND", "message": "Route not found" } }
```

| Status | Code                         | When                                                                  |
| ------ | ---------------------------- | --------------------------------------------------------------------- |
| `400`  | `VALIDATION_ERROR`           | Malformed JSON, or a missing, unknown or invalid field or other input |
| `401`  | `UNAUTHENTICATED`            | No valid session                                                      |
| `401`  | `INVALID_CREDENTIALS`        | Login failed, or the current password is wrong                        |
| `403`  | `FORBIDDEN`                  | A storekeeper calls an endpoint for admins only                       |
| `404`  | `NOT_FOUND`                  | Unknown route, with a valid session                                   |
| `404`  | `EMPLOYEE_NOT_FOUND`         | No employee with this id                                              |
| `404`  | `PRODUCT_NOT_FOUND`          | No product with this id                                               |
| `404`  | `DOCUMENT_NOT_FOUND`         | No document with this id                                              |
| `409`  | `USERNAME_TAKEN`             | The username of a new employee exists already                         |
| `409`  | `LAST_ADMIN`                 | The change would leave no active admin                                |
| `409`  | `SKU_TAKEN`                  | Another product has the SKU already                                   |
| `409`  | `UNIT_LOCKED`                | The unit would change on a product that has movements                 |
| `409`  | `PRODUCT_HAS_STOCK`          | A product with stock would be deactivated                             |
| `409`  | `PRODUCT_DEACTIVATED`        | A new document or a cancellation involves a deactivated product       |
| `409`  | `IDEMPOTENCY_KEY_REUSED`     | The key belongs to a document with other data or another employee     |
| `409`  | `DUPLICATE_DOCUMENT`         | The same paper is recorded already and the duplicate is unconfirmed   |
| `409`  | `INSUFFICIENT_STOCK`         | An issue or a cancellation would make the stock of a product negative |
| `409`  | `DOCUMENT_ALREADY_CANCELLED` | The document has been cancelled before                                |
| `413`  | `PAYLOAD_TOO_LARGE`          | The request body is too large                                         |
| `429`  | `TOO_MANY_ATTEMPTS`          | Too many failed logins or wrong current passwords                     |
| `500`  | `INTERNAL_ERROR`             | Unexpected error                                                      |

## Project structure

- `src/server.ts`: opens the database and the port
- `src/app.ts`: builds the Express app from a database connection and settings
- `src/auth/`: login, the login attempt limit, logout, changing one's own password, sessions, the check that protects every route and the check for admins
- `src/health/`: one folder per feature, with its tests
- `src/employees/`: creating, listing and changing employees, resetting their passwords, username and password rules, and the admin creation command
- `src/products/`: creating, listing and changing products, their stock and history, and the rules for SKUs, names, units and quantities
- `src/documents/`: recording receipts and issues, reading and cancelling documents, the rules for their fields, and the protection from repeated requests and duplicate papers
- `src/db/`: database connection and Drizzle schema
- `docs/adr/`: architecture decisions
