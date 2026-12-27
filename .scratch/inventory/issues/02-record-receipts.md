# 02: Record receipts and show stock

**What to build:** An employee records a receipt with one or more products, and the list of products shows the new stock. They can open the document with all its lines. A request that is sent again returns the document it created the first time. See `../spec.md`: "Schema", "Documents", "Quantities", "Stock", "Duplicate protection", "Order of checks", "API contract"; also ADR-0003 and ADR-0004.

**Blocked by:** 01 (Create and list products)

**Status:** ready-for-agent

Recording

- [ ] `POST /receipts` returns `201` with the document as the spec describes it, including its lines, the employee who recorded it and the time. The cancellation fields are `null`.
- [ ] `reason`, `documentNumber`, `documentDate` and 1 to 200 `lines` are required. `note` is optional, but required and not empty with the reason `other`.
- [ ] The document number is stored in upper case and allows the same characters as an SKU, up to 64. The note has up to 500 characters. Cyrillic letters are refused in both.
- [ ] The document date must be a real calendar date. Today in the server's local time zone is accepted and tomorrow is refused, tested with fake time.
- [ ] The same product twice in one document gives `400 VALIDATION_ERROR`
- [ ] An unknown product in a line gives `404 PRODUCT_NOT_FOUND`. When any line fails, nothing is saved.

Quantities and stock

- [ ] A quantity is greater than 0 and at most 1,000,000: whole for `pcs`, up to three decimal places for other units. `1.005` kg is accepted; `2.5555` kg and `1.5` pcs are refused, not rounded.
- [ ] `POST /products` and `GET /products` return `stock`, which is `0` for a product without movements. Receipts of `0.1` and `0.2` give exactly `0.3`.
- [ ] Stock is calculated from movements and is not stored

Repeated requests

- [ ] A missing `Idempotency-Key` header, or one that is not a UUID, gives `400 VALIDATION_ERROR`
- [ ] The same key with the same data gives `200` with the existing document and leaves stock unchanged. Data is compared after normalization, as the spec describes.
- [ ] Two parallel requests with one key create one document
- [ ] The same key with other data, or from another employee, gives `409 IDEMPOTENCY_KEY_REUSED`
- [ ] A failed request does not use up its key

Reading and the rest

- [ ] `GET /documents/:id` returns `200` with the document. An unknown id gives `404 DOCUMENT_NOT_FOUND`, an invalid one `400 VALIDATION_ERROR`.
- [ ] Parsing of a positive integer id is shared between employees and documents, and the employee endpoints behave as before
- [ ] When several problems apply, the first one in the spec's order is reported
- [ ] A storekeeper can use both new endpoints. Without a session both give `401 UNAUTHENTICATED`.
- [ ] The documents and movements tables ship as one generated migration that already has the columns for issues and cancellation
- [ ] The README describes the endpoints, the header, the new errors and the new module
