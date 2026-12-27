# Record movements in documents with idempotency keys

Movements are recorded in documents: a header with the reason, the document number and date, and one or more movements. A document is saved or cancelled as a whole. We chose this because one supplier's invoice usually covers several products, and moving existing movements into documents later would be a costly migration.

Two different mistakes can record a document twice, so there are two checks:

- **The client repeats a request.** Every new document needs an `Idempotency-Key` header with a UUID made by the client. The key is stored on the document. The same key with the same data returns the existing document, and with other data it is rejected.
- **An employee enters the same paper again.** A document is rejected when one of the same kind, with the same reason, document number and document date, exists and is not cancelled, unless the request explicitly confirms the duplicate.

## Considered Options

- **Separate movements without a document**: simpler, but the number and date would be repeated on every movement, and an invoice could be saved in part.
- **A unique document number**: rejects valid invoices, because suppliers number their documents independently.
- **A supplier directory, with the supplier as part of the check**: more exact, but adds a table and endpoints to prevent a coincidence that is rare in a small shop.
- **A separate table of idempotency keys**: works for any endpoint, but only documents need it now. Products are already protected by their unique SKU.

## Consequences

- The database cannot enforce the second check with a unique constraint, because a confirmed duplicate is allowed. It runs in the transaction that saves the document.
- One wrong line means cancelling the whole document and recording it again. A cancellation that would make the stock of any product negative is rejected entirely.
- An issue may have no document number. The idempotency key is then its only protection against duplicates.
- A client must keep the key when it retries and make a new one for a new document. A client that makes a new key for each retry loses the first protection.
