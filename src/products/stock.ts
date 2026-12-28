import { and, asc, eq, inArray, isNull, lt, sql } from 'drizzle-orm';
import type { Database } from '../db/database.ts';
import { documents, movements, products } from '../db/schema.ts';
import { ApiError } from '../errors.ts';
import { quoteSkus } from './product.ts';

const stockSum = sql<number>`sum(case ${documents.kind} when 'receipt' then ${movements.quantity} else -${movements.quantity} end)`;

/**
 * Returns the stock of each product by id, in thousandths of its unit. A product
 * whose movements are all cancelled, or that has none, is missing. `productId`
 * limits the result to one product.
 */
export function readStock(
  db: Pick<Database, 'select'>,
  productId?: number,
): Map<number, number> {
  const rows = db
    .select({ productId: movements.productId, stock: stockSum })
    .from(movements)
    .innerJoin(documents, eq(documents.id, movements.documentId))
    .where(
      and(
        isNull(documents.cancelledAt),
        productId === undefined
          ? undefined
          : eq(movements.productId, productId),
      ),
    )
    .groupBy(movements.productId)
    .all();
  return new Map(rows.map(({ productId, stock }) => [productId, stock]));
}

/**
 * Throws when a document has made the stock of any of its products negative. Call
 * it after the change and in the same transaction, so that the error undoes it.
 */
export function requireStockNotNegative(
  db: Pick<Database, 'select'>,
  documentId: number,
): void {
  const productIds = db
    .select({ id: movements.productId })
    .from(movements)
    .where(eq(movements.documentId, documentId));
  const short = db
    .select({ sku: products.sku })
    .from(movements)
    .innerJoin(documents, eq(documents.id, movements.documentId))
    .innerJoin(products, eq(products.id, movements.productId))
    .where(
      and(
        isNull(documents.cancelledAt),
        inArray(movements.productId, productIds),
      ),
    )
    .groupBy(products.id)
    .having(lt(stockSum, 0))
    .orderBy(asc(products.sku))
    .all();
  if (short.length > 0) {
    throw new ApiError(
      409,
      'INSUFFICIENT_STOCK',
      `Not enough stock of: ${quoteSkus(short)}`,
    );
  }
}
