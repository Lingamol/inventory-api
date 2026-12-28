import { and, desc, eq, lt } from 'drizzle-orm';
import type { Database } from '../db/database.ts';
import { documents, movements, products } from '../db/schema.ts';
import {
  cancellers,
  type DocumentHeader,
  headerColumns,
  recorders,
} from '../documents/document.ts';
import { productNotFound } from './product.ts';
import { fromThousandths } from './quantity.ts';

/** A movement as the history of its product shows it. */
export type ProductMovement = {
  id: number;
  quantity: number;
  document: DocumentHeader;
};

export type HistoryPart = {
  /** The highest number of movements to return. */
  limit: number;
  /** Only movements with a smaller id are returned. */
  before?: number | undefined;
};

/**
 * Returns the movements of a product, newest first, or throws when no product has
 * this id.
 */
export function listMovements(
  db: Database,
  productId: number,
  { limit, before }: HistoryPart,
): ProductMovement[] {
  const product = db
    .select({ id: products.id })
    .from(products)
    .where(eq(products.id, productId))
    .get();
  if (product === undefined) {
    throw productNotFound(productId);
  }

  return db
    .select({
      ...headerColumns,
      movementId: movements.id,
      quantity: movements.quantity,
    })
    .from(movements)
    .innerJoin(documents, eq(documents.id, movements.documentId))
    .innerJoin(recorders, eq(recorders.id, documents.recordedBy))
    .leftJoin(cancellers, eq(cancellers.id, documents.cancelledBy))
    .where(
      and(
        eq(movements.productId, productId),
        before === undefined ? undefined : lt(movements.id, before),
      ),
    )
    .orderBy(desc(movements.id))
    .limit(limit)
    .all()
    .map(({ movementId, quantity, ...document }) => ({
      id: movementId,
      quantity: fromThousandths(quantity),
      document,
    }));
}
