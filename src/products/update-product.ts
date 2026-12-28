import { and, eq, ne } from 'drizzle-orm';
import type { Database } from '../db/database.ts';
import { movements, products } from '../db/schema.ts';
import { ApiError } from '../errors.ts';
import {
  type Product,
  parseProductName,
  parseSku,
  productColumns,
  productNotFound,
  skuTaken,
} from './product.ts';
import { fromThousandths } from './quantity.ts';
import { readStock } from './stock.ts';

export type ProductChanges = Partial<
  Pick<Product, 'sku' | 'name' | 'unit' | 'active'>
>;

/** Changes a product, or throws and changes nothing. */
export function updateProduct(
  db: Database,
  id: number,
  input: ProductChanges,
): Product {
  const changes: ProductChanges = {
    ...input,
    ...(input.sku !== undefined && { sku: parseSku(input.sku) }),
    ...(input.name !== undefined && { name: parseProductName(input.name) }),
  };

  return db.transaction((tx) => {
    const product = tx
      .select(productColumns)
      .from(products)
      .where(eq(products.id, id))
      .get();
    if (product === undefined) {
      throw productNotFound(id);
    }

    if (changes.sku !== undefined) {
      requireFreeSku(tx, id, changes.sku);
    }
    if (
      changes.unit !== undefined &&
      changes.unit !== product.unit &&
      hasMovements(tx, id)
    ) {
      throw new ApiError(
        409,
        'UNIT_LOCKED',
        `The unit of product "${product.sku}" cannot change, because the product has movements`,
      );
    }
    const stock = readStock(tx, id).get(id) ?? 0;
    if (changes.active === false && stock > 0) {
      throw new ApiError(
        409,
        'PRODUCT_HAS_STOCK',
        `Product "${product.sku}" has stock and cannot be deactivated`,
      );
    }

    tx.update(products).set(changes).where(eq(products.id, id)).run();
    return { ...product, ...changes, stock: fromThousandths(stock) };
  });
}

/** Throws when another product has the SKU. */
function requireFreeSku(
  db: Pick<Database, 'select'>,
  id: number,
  sku: string,
): void {
  const other = db
    .select({ id: products.id })
    .from(products)
    .where(and(eq(products.sku, sku), ne(products.id, id)))
    .get();
  if (other !== undefined) {
    throw skuTaken(sku);
  }
}

/** Movements of cancelled documents count as well. */
function hasMovements(db: Pick<Database, 'select'>, id: number): boolean {
  const movement = db
    .select({ id: movements.id })
    .from(movements)
    .where(eq(movements.productId, id))
    .limit(1)
    .get();
  return movement !== undefined;
}
