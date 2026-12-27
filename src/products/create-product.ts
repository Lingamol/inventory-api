import type { Database } from '../db/database.ts';
import { products } from '../db/schema.ts';
import { ApiError } from '../errors.ts';
import {
  type Product,
  parseProductName,
  parseSku,
  productColumns,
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
    throw new ApiError(409, 'SKU_TAKEN', `SKU "${sku}" is taken`);
  }
  return { ...product, stock: 0 };
}
