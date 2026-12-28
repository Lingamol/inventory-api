import type { Database } from '../db/database.ts';
import { products } from '../db/schema.ts';
import {
  type Product,
  parseProductName,
  parseSku,
  productColumns,
  skuTaken,
} from './product.ts';

export type CreateProductInput = Pick<Product, 'sku' | 'name' | 'unit'>;

/** Creates an active product. Never changes an existing one. */
export function createProduct(
  db: Database,
  input: CreateProductInput,
): Product {
  const sku = parseSku(input.sku);
  const name = parseProductName(input.name);

  const product = db
    .insert(products)
    .values({ sku, name, unit: input.unit })
    .onConflictDoNothing({ target: products.sku })
    .returning(productColumns)
    .get();
  // The types miss that a conflict returns no row.
  if (product === undefined) {
    throw skuTaken(sku);
  }
  return { ...product, stock: 0 };
}
