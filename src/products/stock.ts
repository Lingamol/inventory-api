import { eq, isNull, sql } from 'drizzle-orm';
import type { Database } from '../db/database.ts';
import { documents, movements } from '../db/schema.ts';

/**
 * Returns the stock of each product by id, in thousandths of its unit. A product
 * whose movements are all cancelled, or that has none, is missing.
 */
export function readStock(db: Pick<Database, 'select'>): Map<number, number> {
  const rows = db
    .select({
      productId: movements.productId,
      stock: sql<number>`sum(case ${documents.kind} when 'receipt' then ${movements.quantity} else -${movements.quantity} end)`,
    })
    .from(movements)
    .innerJoin(documents, eq(documents.id, movements.documentId))
    .where(isNull(documents.cancelledAt))
    .groupBy(movements.productId)
    .all();
  return new Map(rows.map(({ productId, stock }) => [productId, stock]));
}
