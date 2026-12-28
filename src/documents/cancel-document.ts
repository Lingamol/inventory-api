import { eq } from 'drizzle-orm';
import type { Database } from '../db/database.ts';
import { documents, movements, products } from '../db/schema.ts';
import { ApiError } from '../errors.ts';
import { requireActive } from '../products/product.ts';
import { requireStockNotNegative } from '../products/stock.ts';
import { type Document, getDocument } from './document.ts';

/**
 * Cancels a document, so that its movements no longer count towards stock, or
 * throws and changes nothing.
 */
export function cancelDocument(
  db: Database,
  id: number,
  cancelledBy: number,
): Document {
  return db.transaction((tx) => {
    if (getDocument(tx, id).cancelledAt !== null) {
      throw new ApiError(
        409,
        'DOCUMENT_ALREADY_CANCELLED',
        `The document with id ${id} is already cancelled`,
      );
    }
    requireActive(
      tx
        .select({ sku: products.sku, active: products.active })
        .from(movements)
        .innerJoin(products, eq(products.id, movements.productId))
        .where(eq(movements.documentId, id))
        .all(),
    );

    tx.update(documents)
      .set({ cancelledBy, cancelledAt: new Date() })
      .where(eq(documents.id, id))
      .run();
    requireStockNotNegative(tx, id);
    return getDocument(tx, id);
  });
}
