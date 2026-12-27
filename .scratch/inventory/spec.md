# Inventory

Status: ready-for-agent

Terms follow `GLOSSARY.md`. Stock follows ADR-0003, documents and duplicate protection follow ADR-0004, database access follows ADR-0001.

## Problem Statement

Employees of the shop can log in, but the API cannot tell them what the shop has. Nobody can see how much of a product is left, how it got there, or who recorded it. Without that, the shop learns about shortages at the shelf, cannot explain a difference, and can count the same delivery twice.

## Solution

Employees keep a list of products and record what enters and leaves the inventory. A receipt brings products in, an issue takes them out. Both are documents that can cover several products and state a reason. A receipt also has the number and date of the paper that confirms it.

The API shows the current stock of every product and the history of each product, including who recorded each document. Stock is never negative: an issue of more than there is gets refused. A document recorded by mistake is cancelled, not edited, so the history stays complete. A repeated request does not record a document twice, and entering the same paper again is refused unless the employee confirms it.

## User Stories

### Products

1. As an employee, I want to create a product with a name, an SKU and a unit, so that I can record its movements.
2. As an employee, I want to be told when an SKU is taken, so that one code never means two products.
3. As an employee, I want SKUs to match in any letter case, so that `ab-1` and `AB-1` do not become two products.
4. As an employee, I want to choose the unit from a fixed list, so that one unit is not written in several ways.
5. As an employee, I want to correct a product's name or SKU at any time, so that a typing mistake does not stay forever.
6. As an employee, I want to correct the unit of a product that has no movements yet, so that I can fix a mistake made at creation.
7. As an employee, I want the unit to be locked after the first movement, so that recorded quantities keep their meaning.
8. As an employee, I want to deactivate a product the shop no longer works with, so that nobody records movements for it by accident.
9. As an employee, I want the API to refuse to deactivate a product that still has stock, so that goods on the shelf are not forgotten.
10. As an employee, I want to activate a deactivated product again, so that a returning product keeps its history.
11. As the shop owner, I want products never to be deleted, so that the history always refers to a known product.

### Receipts

12. As an employee, I want to record a receipt with several products, so that one supplier's invoice is one document.
13. As an employee, I want to give a receipt a reason, so that a supplier delivery can be told apart from a customer return.
14. As an employee, I want to record the stock the shop already has when it starts using the API, so that stock is right from the beginning.
15. As the shop owner, I want every receipt to have a document number and a document date, so that I can find the paper that confirms it.
16. As an employee, I want to enter the date on the paper even if it is earlier than today, so that a delivery recorded late is described correctly.
17. As an employee, I want a document date in the future to be refused, so that a typing mistake is caught.
18. As an employee, I want to record quantities such as 2.5 kg, so that goods sold by weight are counted exactly.
19. As an employee, I want a fractional number of pieces to be refused, so that an obvious mistake is caught.

### Issues

20. As an employee, I want to record an issue with several products, so that one sale is one document.
21. As an employee, I want to give every issue a reason, so that sales can be told apart from damage and loss.
22. As an employee, I want to explain the reason `other` in a note, so that it is never a mystery.
23. As an employee, I want an issue of more than the stock to be refused, so that stock never becomes negative.
24. As an employee, I want to know which products do not have enough stock, so that I can correct the issue.
25. As an employee, I want an issue to be saved whole or not at all, so that I never have to find out which half was recorded.
26. As an employee, I want to record an issue without a document number, so that I can record a broken bottle that has no paper.
27. As an employee, I want to give an issue a document number and date when there is a paper, so that a sale can be matched to its till receipt.
28. As the shop owner, I want two employees who issue the last item at the same moment not to both succeed, so that stock matches the shelf.

### Duplicates

29. As an employee, I want a request that is sent again after a lost connection not to record a second document, so that stock is not counted twice.
30. As a client developer, I want a repeated request to return the document it created the first time, so that I can carry on as if the first response had arrived.
31. As a client developer, I want an error when I use one idempotency key for different data, so that I notice a mistake in my client.
32. As an employee, I want to be stopped when I enter the same paper a second time, so that a colleague and I do not record one delivery twice.
33. As an employee, I want to confirm that a document only looks like a duplicate, so that two suppliers may use the same number on the same date.
34. As an employee, I want to record a corrected document with the same number after cancelling the wrong one, so that the number still matches the paper.

### Cancellation

35. As an employee, I want to cancel a document recorded by mistake, so that stock is right again.
36. As an employee, I want a cancelled document to stay in the history, marked as cancelled, so that nothing disappears.
37. As the shop owner, I want to see who cancelled a document and when, so that I can ask them about it.
38. As an employee, I want the API to refuse to cancel a receipt whose products have already been issued, so that stock never becomes negative.
39. As an employee, I want to be told when a document has already been cancelled, so that I know that nothing more is needed.

### Stock and history

40. As an employee, I want to see all products with their current stock, so that I know what the shop has.
41. As an employee, I want to see products with no stock and deactivated products in the same list, so that the list is complete.
42. As an employee, I want to see the history of one product, newest first, so that I can explain its stock.
43. As an employee, I want to see in each movement who recorded it and when, so that I know whom to ask.
44. As an employee, I want to see the username and not only an id, so that a storekeeper, who cannot list employees, can read the history.
45. As the shop owner, I want movements recorded by a deactivated employee to keep that employee's name, so that the history survives staff changes.
46. As an employee, I want to load a long history in parts, so that a popular product does not take long to open.
47. As an employee, I want to open the document behind a movement with all its lines, so that I can see what else came with it.

### Access

48. As the shop owner, I want every inventory endpoint to require a session, so that strangers cannot read or change the inventory.
49. As a storekeeper, I want to do all inventory work without an admin, so that work does not stop when no admin is there.

## Implementation Decisions

### Modules

- Two new feature modules, products and documents, follow the shape of the employees module: a thin router that parses input, and functions that run the rules in a transaction.
- Both routers are mounted after the existing session checks, so they are protected without extra steps. All endpoints are open to both roles.
- Parsing of a positive integer id exists only for employees now. It becomes shared, with the name of the entity in its message. The employee endpoints keep their behaviour.

### Schema

- **products**: integer id, unique SKU stored in upper case, name, unit, active flag, creation time.
- **documents**: integer id, kind (`receipt` or `issue`), reason, document number stored in upper case, document date, note, unique idempotency key, employee who recorded it and time, employee who cancelled it and time.
- **movements**: integer id, reference to the document, reference to the product, quantity. The quantity is a positive integer number of thousandths of the unit. The document's kind gives the direction.
- Indexes serve the movements of a product, the movements of a document and the search for a matching document number.
- There is no stock column. The schema ships as two generated migrations, applied manually as today: one for products, and one for documents and movements.

### Products

- The name has 1 to 200 characters and does not have to be unique.
- The SKU has 1 to 32 characters from `A-Z`, `0-9`, `.`, `_`, `-` and `/`. Input is converted to upper case before it is checked. It is unique among all products, including deactivated ones.
- The unit is one of `pcs`, `kg`, `g`, `l`, `ml` and `m`. It can change only while the product has no movements at all; movements of cancelled documents count as well. Sending the current unit again is not a change.
- Only a product with zero stock can be deactivated. A deactivated product takes no new movements, and a document that contains it cannot be cancelled until it is activated. Its name and SKU can still be changed.
- A `PATCH` with several fields is applied whole or not at all.

### Documents

- A document has 1 to 200 lines, each with a product and a quantity. The same product twice in one document is a validation error.
- Reasons for a receipt: `supplier_delivery`, `customer_return`, `stocktake_surplus`, `opening_stock`, `other`.
- Reasons for an issue: `sale`, `damage`, `expiry`, `loss`, `supplier_return`, `internal_use`, `other`.
- The note is optional and has up to 500 characters. With the reason `other` it is required and must not be empty.
- The document number has 1 to 64 characters from `A-Z`, `0-9`, `.`, `_`, `-` and `/`. Input is converted to upper case before it is checked, as with an SKU. The document date is a real calendar date written as `YYYY-MM-DD` and not later than today in the server's local time zone.
- A receipt needs both the document number and the document date. An issue has both or neither.
- The document date is information only. Stock changes at the moment of recording, and the server sets that time.
- Letters in product names and notes must be from the Latin script, accented ones included. Text with letters of another script, such as Cyrillic, is a validation error. Digits, punctuation and symbols are allowed.
- Spaces at both ends of names, SKUs, document numbers and notes are removed before the checks.
- Movements and documents are never edited or deleted. The only change to a document is its cancellation.

### Quantities

- A quantity is a JSON number greater than 0 and at most 1,000,000. `pcs` allows whole numbers only, other units up to three decimal places. Anything else is refused and never rounded.
- The conversion to thousandths must tolerate binary floating point: `1.005 * 1000` is not a whole number in JavaScript, yet `1.005` is a valid quantity.
- Responses use the same number format. Stock is a sum of integers, converted only for the response.

### Stock

- Stock is the sum of receipt quantities minus the sum of issue quantities, without cancelled documents.
- The check that no stock is negative and the change that it guards run in one synchronous transaction.

### Duplicate protection

- `POST /receipts` and `POST /issues` need an `Idempotency-Key` header with a UUID, compared without regard to letter case. A missing or malformed key is a validation error.
- A key belongs to one document forever, across receipts and issues. A request that fails does not use up its key.
- If the key exists, the request is compared with the stored document after normalization: kind, reason, document number, document date, note, lines in order, and the employee who recorded it. If all match, the response is `200` with the document as it is now, even if it has been cancelled since. Otherwise it is `409`.
- `confirmDuplicate` is not part of that comparison.
- A new document that has a document number is refused when a document that is not cancelled has the same kind, reason, number and date. Letter case does not matter, because numbers are stored in upper case.
- `confirmDuplicate: true` skips this second check only.
- The key lookup, the duplicate check, the stock check and the insert run in one transaction.

### Order of checks

When several problems apply, the first one in this order is reported: input format, idempotency key, unknown product, deactivated product, quantity not allowed for the unit, duplicate document, insufficient stock.

### API contract

A product in a response has `id`, `sku`, `name`, `unit`, `active` and `stock`.

A document has `id`, `kind`, `reason`, `documentNumber`, `documentDate`, `note`, `recordedBy`, `recordedAt`, `cancelledBy`, `cancelledAt` and `lines`. Each line has `movementId`, `product` with `id`, `sku`, `name` and `unit`, and `quantity`.

A movement in a product's history has `id`, `quantity` and `document`, which has the fields of a document without `lines`.

`recordedBy` and `cancelledBy` have `id` and `username`. Fields without a value are `null`. Times are ISO 8601 in UTC. Quantities are always positive; `kind` gives the direction.

| Endpoint | Request | Success |
| --- | --- | --- |
| `POST /products` | `sku`, `name`, `unit` | `201` with the product |
| `GET /products` | none | `200` with an array of all products, including deactivated ones, ordered by name |
| `PATCH /products/:id` | one or more of `sku`, `name`, `unit`, `active` | `200` with the product |
| `GET /products/:id/movements` | query `limit`, `before` | `200` with an array of movements, newest first |
| `POST /receipts` | `reason`, `documentNumber`, `documentDate`, `lines`, optional `note` and `confirmDuplicate` | `201` with the document, or `200` for a repeated request |
| `POST /issues` | `reason`, `lines`, optional `documentNumber` with `documentDate`, `note` and `confirmDuplicate` | `201` with the document, or `200` for a repeated request |
| `GET /documents/:id` | none | `200` with the document |
| `POST /documents/:id/cancellation` | none | `200` with the cancelled document |

A line in a request has `productId` and `quantity`.

- Products are ordered by name in English alphabetical order without regard to letter case, then by id.
- `limit` is 1 to 200 and defaults to 50. `before` is a movement id; only movements with a smaller id are returned. An array shorter than `limit` is the last part. The history includes movements of cancelled documents.

New errors in the existing JSON format:

| Status | Code | When |
| --- | --- | --- |
| `404` | `PRODUCT_NOT_FOUND` | No product with this id, in the path or in a line |
| `404` | `DOCUMENT_NOT_FOUND` | No document with this id |
| `409` | `SKU_TAKEN` | The SKU exists, including on a deactivated product |
| `409` | `UNIT_LOCKED` | The unit would change on a product that has movements |
| `409` | `PRODUCT_HAS_STOCK` | A product with stock would be deactivated |
| `409` | `PRODUCT_DEACTIVATED` | A new document or a cancellation involves a deactivated product |
| `409` | `INSUFFICIENT_STOCK` | An issue or a cancellation would make stock negative |
| `409` | `DUPLICATE_DOCUMENT` | The same paper has been recorded already and the duplicate is not confirmed |
| `409` | `IDEMPOTENCY_KEY_REUSED` | The key belongs to a document with other data or another employee |
| `409` | `DOCUMENT_ALREADY_CANCELLED` | The document has been cancelled before |

Invalid input is `400` with `VALIDATION_ERROR`, as now. This includes unknown body fields, invalid `limit` or `before`, and a quantity that the product's unit does not allow. Messages about products name their SKUs, or the id when the product is unknown. The message of `DUPLICATE_DOCUMENT` names the id of the existing document.

### Dependencies and documentation

- No new packages.
- The README documents the new endpoints, errors and project structure, and no longer says that there are no inventory endpoints.

## Testing Decisions

A good test describes what a client can observe: status, body and the effect on later requests. It does not check internal calls or read tables to confirm a result that the API can show.

There is one seam, and it exists already: **HTTP requests against the app factory with a real temporary SQLite database.** Prior art: the employees and authentication tests, which use supertest and the test API helper. That helper applies the real migrations, so the new migrations are tested too. The shared helper may get a way to send requests as a logged-in employee. No new seam is needed.

These behaviours get explicit tests:

- **Stock:** an issue of exactly the stock succeeds and one of more fails. When one line of several fails, nothing is saved. Of two parallel issues of the last item, exactly one succeeds. A cancelled document no longer counts.
- **Quantities:** `1.005` kg is accepted, `2.5555` kg and `1.5` pcs are refused, and `0.1` plus `0.2` gives exactly `0.3`.
- **Idempotency:** a repeat returns the same document and leaves stock unchanged. Two parallel requests with one key create one document. Other data, another kind or another employee is refused. A failed request does not use up its key. A repeat after cancellation returns the cancelled document.
- **Duplicate papers:** refused in another letter case; accepted with another date, another reason, a confirmation, or after cancellation.
- **Cancellation:** refused when stock would become negative, when a product is deactivated and when repeated. In each case nothing changes.
- **Product rules:** SKU in another letter case, the unit lock including after cancellation, and deactivation with and without stock.
- **History:** order, parts with `limit` and `before`, and the names of a deactivated employee and of the employee who cancelled.
- **Access:** a storekeeper can use every new endpoint, and none works without a session.
- **Latin text:** Cyrillic letters are refused in a product name, an SKU, a document number and a note, including a Cyrillic letter that looks like a Latin one.
- **Document date:** today is accepted and tomorrow refused, with the clock set by the test runner's fake time.

## Out of Scope

- Prices, costs and the value of stock.
- Directories of suppliers and customers.
- Several warehouses or storage places, and transfers between them.
- Movements that take effect in the past.
- Editing a document, cancelling a single line, and undoing a cancellation.
- Deleting products.
- Listing or searching documents, and searching or filtering products.
- Barcodes.
- Low-stock alerts and reports.
- Units defined by employees, and conversion between units.
- A stocktake procedure. Its result is recorded as a receipt with `stocktake_surplus` or an issue with `loss`.
- Idempotency keys on other endpoints.

## Further Notes

- Protection from repeated requests depends on the client: it must keep the key when it retries and make a new one for each new document.
- An issue without a document number is protected only by its key. If an employee enters it twice, it is recorded twice.
- `confirmDuplicate` relies on the employee's judgement. A confirmed duplicate can be cancelled like any other document.
- Two suppliers with the same document number on the same date are the case that a supplier directory would solve. It can be added later without changing existing documents.
- An error in the server's clock or time zone affects which document dates are accepted.
