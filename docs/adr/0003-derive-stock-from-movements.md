# Derive stock from movements

A product's stock is not stored. It is the sum of the product's movements, with receipts added and issues subtracted, leaving out cancelled documents. We chose this because stock can then never disagree with the history that explains it, and summing indexed rows in a local SQLite file is fast enough for one small shop.

## Considered Options

- **A stock column on the product**: faster to read, but every write has to keep it in step with the movements, and a single mistake leaves a wrong number that nothing explains.

## Consequences

- Recording an issue and cancelling a receipt must check in the same transaction as the change that no stock becomes negative. The synchronous driver (ADR-0001) keeps other requests of the same process out of that transaction.
- Movements are never changed or deleted. A mistake is corrected by cancelling the document and recording it again.
- Listing stock takes longer as the history grows. If that becomes a problem, a stored total can be added and filled from the movements.
