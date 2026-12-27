# 04: Record issues

**What to build:** An employee records products that leave the inventory, with a reason such as a sale or damage. An issue of more than the stock is refused, so stock is never negative. See `../spec.md`: "Documents", "Stock", "Duplicate protection", "Order of checks", "API contract".

**Blocked by:** 03 (Refuse duplicate papers)

**Status:** ready-for-agent

- [ ] `POST /issues` returns `201` with the document, and `GET /products` shows the reduced stock
- [ ] The reason is required and comes from the list for issues. A reason that exists only for receipts is refused, and the other way round. With `other`, a note is required.
- [ ] `documentNumber` and `documentDate` are both present or both absent; only one of them gives `400 VALIDATION_ERROR`
- [ ] An issue of exactly the stock succeeds. One of more gives `409 INSUFFICIENT_STOCK`, and the message names the SKUs of all products that do not have enough.
- [ ] When one line of several does not have enough stock, nothing is saved
- [ ] Of two parallel issues of the last item, exactly one succeeds
- [ ] `Idempotency-Key` works as for receipts. A repeat succeeds even when the first issue used up all the stock. A key that belongs to a receipt gives `409 IDEMPOTENCY_KEY_REUSED`.
- [ ] An issue with a document number is checked for duplicates against issues only. Issues without a number are never duplicates of each other.
- [ ] `GET /documents/:id` returns an issue
- [ ] Quantity, text and date rules are the same as for receipts
- [ ] A storekeeper can use the endpoint. Without a session it gives `401 UNAUTHENTICATED`.
- [ ] The README describes the endpoint, the reasons and the new error
