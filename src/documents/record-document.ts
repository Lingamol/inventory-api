import { and, asc, eq, inArray, isNull } from 'drizzle-orm';
import type { Database } from '../db/database.ts';
import { documents, movements, products } from '../db/schema.ts';
import { ApiError } from '../errors.ts';
import { productNotFound, requireActive } from '../products/product.ts';
import { fromThousandths, requireAllowedByUnit } from '../products/quantity.ts';
import { requireStockNotNegative } from '../products/stock.ts';
import { type Document, getDocument } from './document.ts';

/** A document to record, with every value in its stored form. */
export type NewDocument = Pick<
  typeof documents.$inferSelect,
  | 'kind'
  | 'reason'
  | 'documentNumber'
  | 'documentDate'
  | 'note'
  | 'idempotencyKey'
  | 'recordedBy'
> & {
  lines: NewLine[];
  /** Records the document even when another one has the same paper. */
  confirmDuplicate: boolean;
};

/** The quantity is in thousandths of the product's unit. */
export type NewLine = Pick<
  typeof movements.$inferSelect,
  'productId' | 'quantity'
>;

export interface RecordedDocument {
  document: Document;
  /** False when an earlier request with the same key has recorded it. */
  created: boolean;
}

/**
 * Records a document with all its lines, or throws and saves nothing. A repeated
 * request returns the document that the first one recorded, as it is now.
 */
export function recordDocument(
  db: Database,
  input: NewDocument,
): RecordedDocument {
  const { lines, confirmDuplicate, ...header } = input;
  return db.transaction((tx) => {
    const existing = findByKey(tx, input.idempotencyKey);
    if (existing !== undefined) {
      if (!isSameDocument(existing, input)) {
        throw new ApiError(
          409,
          'IDEMPOTENCY_KEY_REUSED',
          'The idempotency key belongs to another document',
        );
      }
      return { document: existing, created: false };
    }

    requireValidLines(tx, lines);
    if (!confirmDuplicate) {
      requireNewPaper(tx, input);
    }

    const { id } = tx
      .insert(documents)
      .values({ ...header, recordedAt: new Date() })
      .returning({ id: documents.id })
      .get();
    tx.insert(movements)
      .values(lines.map((line) => ({ ...line, documentId: id })))
      .run();
    if (input.kind === 'issue') {
      requireStockNotNegative(tx, id);
    }
    return { document: getDocument(tx, id), created: true };
  });
}

function findByKey(
  db: Pick<Database, 'select'>,
  idempotencyKey: string,
): Document | undefined {
  const row = db
    .select({ id: documents.id })
    .from(documents)
    .where(eq(documents.idempotencyKey, idempotencyKey))
    .get();
  return row && getDocument(db, row.id);
}

/** Tells whether a request would record what a document already contains. */
function isSameDocument(document: Document, input: NewDocument): boolean {
  return (
    document.kind === input.kind &&
    document.reason === input.reason &&
    document.documentNumber === input.documentNumber &&
    document.documentDate === input.documentDate &&
    document.note === input.note &&
    document.recordedBy.id === input.recordedBy &&
    document.lines.length === input.lines.length &&
    document.lines.every((line, index) => {
      const other = input.lines[index];
      return (
        other !== undefined &&
        line.product.id === other.productId &&
        line.quantity === fromThousandths(other.quantity)
      );
    })
  );
}

/** Runs each check on all lines before the next one, to keep the order of checks. */
function requireValidLines(
  db: Pick<Database, 'select'>,
  lines: NewLine[],
): void {
  const ids = lines.map((line) => line.productId);
  const found = new Map(
    db
      .select({
        id: products.id,
        sku: products.sku,
        unit: products.unit,
        active: products.active,
      })
      .from(products)
      .where(inArray(products.id, ids))
      .all()
      .map((product) => [product.id, product]),
  );

  const unknownIds = ids.filter((id) => !found.has(id));
  if (unknownIds.length > 0) {
    throw productNotFound(...unknownIds);
  }
  requireActive([...found.values()]);
  for (const { productId, quantity } of lines) {
    const product = found.get(productId);
    if (product !== undefined) {
      requireAllowedByUnit(product, quantity);
    }
  }
}

/** Throws when a document that is not cancelled already records the same paper. */
function requireNewPaper(
  db: Pick<Database, 'select'>,
  { kind, reason, documentNumber, documentDate }: NewDocument,
): void {
  if (documentNumber === null || documentDate === null) {
    return;
  }
  const existing = db
    .select({ id: documents.id })
    .from(documents)
    .where(
      and(
        eq(documents.documentNumber, documentNumber),
        eq(documents.documentDate, documentDate),
        eq(documents.kind, kind),
        eq(documents.reason, reason),
        isNull(documents.cancelledAt),
      ),
    )
    .orderBy(asc(documents.id))
    .get();
  if (existing !== undefined) {
    throw new ApiError(
      409,
      'DUPLICATE_DOCUMENT',
      `The document with id ${existing.id} has the same reason, document number and document date`,
    );
  }
}
