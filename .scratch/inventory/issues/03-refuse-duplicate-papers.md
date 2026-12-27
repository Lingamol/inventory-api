# 03: Refuse duplicate papers

**What to build:** An employee who enters the same supplier's invoice a second time is stopped, even though it is a new request with a new idempotency key. If it only looks like a duplicate, they confirm it and the receipt is recorded. See `../spec.md`: "Duplicate protection"; also ADR-0004.

**Blocked by:** 02 (Record receipts and show stock)

**Status:** ready-for-agent

- [ ] A receipt with the same reason, document number and document date as an existing one gives `409 DUPLICATE_DOCUMENT` and changes nothing. The message names the id of the existing document.
- [ ] The letter case of the document number does not matter
- [ ] A receipt with another reason, number or date is accepted
- [ ] `confirmDuplicate: true` records the receipt. It skips only this check. A value that is not a boolean gives `400 VALIDATION_ERROR`.
- [ ] After a `409 DUPLICATE_DOCUMENT`, the same request with the same key and `confirmDuplicate: true` is accepted
- [ ] A repeated request with a known key still gives `200` with the existing document, not `DUPLICATE_DOCUMENT`, with or without `confirmDuplicate`
- [ ] The check and the insert run in one transaction
- [ ] The README describes the field, the rule and the error
