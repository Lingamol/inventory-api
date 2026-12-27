# 05: Cancel documents

**What to build:** An employee cancels a receipt or an issue that was recorded by mistake. Its movements stop counting towards stock, the document stays on record with the name of the employee who cancelled it, and the corrected document can be recorded with the same number. See `../spec.md`: "Documents", "Stock", "Duplicate protection", "API contract".

**Blocked by:** 04 (Record issues)

**Status:** ready-for-agent

- [ ] `POST /documents/:id/cancellation` returns `200` with the document, including `cancelledBy` with `id` and `username`, and `cancelledAt`
- [ ] Any employee can cancel a document that another employee recorded, whatever its age
- [ ] Cancelling an issue returns its quantities to stock, and cancelling a receipt removes them
- [ ] A cancellation that would make the stock of any product negative gives `409 INSUFFICIENT_STOCK`, names the SKUs and changes nothing, for the other lines too
- [ ] A second cancellation gives `409 DOCUMENT_ALREADY_CANCELLED` and keeps the first employee and time
- [ ] After a cancellation, a new document with the same reason, number and date is accepted without `confirmDuplicate`
- [ ] A repeated request with the key of a cancelled document gives `200` with the cancelled document and records nothing
- [ ] An unknown id gives `404 DOCUMENT_NOT_FOUND`, an invalid one `400 VALIDATION_ERROR`
- [ ] The checks and the change run in one transaction
- [ ] A storekeeper can use the endpoint. Without a session it gives `401 UNAUTHENTICATED`.
- [ ] The README describes the endpoint and its errors
