# 07: Show the history of a product

**What to build:** An employee opens the history of one product and sees each movement, newest first: how much, in which document, for what reason, who recorded it and who cancelled it. A long history loads in parts. See `../spec.md`: "API contract".

**Blocked by:** 05 (Cancel documents)

**Status:** ready-for-agent

- [ ] `GET /products/:id/movements` returns `200` with the movements of this product only, newest first. Each has `id`, `quantity` and `document`, which has the fields of a document without `lines`.
- [ ] Receipts, issues and movements of cancelled documents are included. Quantities are positive, and `kind` gives the direction.
- [ ] `recordedBy` and `cancelledBy` have `id` and `username`, also when the employee is deactivated
- [ ] `limit` is 1 to 200 and defaults to 50. `before` returns only movements with a smaller id.
- [ ] Following `before` until a part is shorter than `limit` returns every movement exactly once
- [ ] An invalid `limit` or `before` gives `400 VALIDATION_ERROR`
- [ ] A product without movements gives an empty array, an unknown id gives `404 PRODUCT_NOT_FOUND`, and an invalid id gives `400 VALIDATION_ERROR`
- [ ] A storekeeper can use the endpoint. Without a session it gives `401 UNAUTHENTICATED`.
- [ ] The README describes the endpoint and how to load a history in parts
