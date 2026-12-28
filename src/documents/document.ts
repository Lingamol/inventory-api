import { eq } from 'drizzle-orm';
import { alias } from 'drizzle-orm/sqlite-core';
import type { Database } from '../db/database.ts';
import { documents, employees, movements, products } from '../db/schema.ts';
import { ApiError } from '../errors.ts';
import { fromThousandths } from '../products/quantity.ts';

export const recorders = alias(employees, 'recorders');
export const cancellers = alias(employees, 'cancellers');

/**
 * The columns of a document without its lines. A query that selects them joins
 * `recorders` and, because most documents are not cancelled, left joins
 * `cancellers`.
 */
export const headerColumns = {
  id: documents.id,
  kind: documents.kind,
  reason: documents.reason,
  documentNumber: documents.documentNumber,
  documentDate: documents.documentDate,
  note: documents.note,
  recordedBy: { id: recorders.id, username: recorders.username },
  recordedAt: documents.recordedAt,
  cancelledBy: { id: cancellers.id, username: cancellers.username },
  cancelledAt: documents.cancelledAt,
};

/** A document as responses show it, without its lines. */
export type DocumentHeader = NonNullable<ReturnType<typeof readHeader>>;

/** A document as responses show it. */
export type Document = DocumentHeader & { lines: DocumentLine[] };

export type DocumentLine = ReturnType<typeof readLines>[number];

/**
 * Returns a document with its lines in the order they were recorded, or throws
 * when no document has this id.
 */
export function getDocument(
  db: Pick<Database, 'select'>,
  id: number,
): Document {
  const header = readHeader(db, id);
  if (header === undefined) {
    throw new ApiError(404, 'DOCUMENT_NOT_FOUND', `No document with id ${id}`);
  }
  return { ...header, lines: readLines(db, id) };
}

function readHeader(db: Pick<Database, 'select'>, id: number) {
  return db
    .select(headerColumns)
    .from(documents)
    .innerJoin(recorders, eq(recorders.id, documents.recordedBy))
    .leftJoin(cancellers, eq(cancellers.id, documents.cancelledBy))
    .where(eq(documents.id, id))
    .get();
}

function readLines(db: Pick<Database, 'select'>, documentId: number) {
  return db
    .select({
      movementId: movements.id,
      product: {
        id: products.id,
        sku: products.sku,
        name: products.name,
        unit: products.unit,
      },
      quantity: movements.quantity,
    })
    .from(movements)
    .innerJoin(products, eq(products.id, movements.productId))
    .where(eq(movements.documentId, documentId))
    .orderBy(movements.id)
    .all()
    .map((line) => ({ ...line, quantity: fromThousandths(line.quantity) }));
}
