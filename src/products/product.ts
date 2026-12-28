import { eq } from 'drizzle-orm';
import type { Database } from '../db/database.ts';
import { products } from '../db/schema.ts';
import { ApiError, validationError } from '../errors.ts';
import { parseCode, requireLatinText } from '../text.ts';

const MAX_SKU_LENGTH = 32;
const MAX_NAME_LENGTH = 200;

/** A product as responses show it. */
export type Product = Pick<
  typeof products.$inferSelect,
  'id' | 'sku' | 'name' | 'unit' | 'active'
> & { stock: number };

/** The stored part of a product. `readStock` gives its stock. */
export const productColumns = {
  id: products.id,
  sku: products.sku,
  name: products.name,
  unit: products.unit,
  active: products.active,
};

/** Returns the stored part of a product, or throws when no product has this id. */
export function getProduct(
  db: Pick<Database, 'select'>,
  id: number,
): Omit<Product, 'stock'> {
  const product = db
    .select(productColumns)
    .from(products)
    .where(eq(products.id, id))
    .get();
  if (product === undefined) {
    throw productNotFound(id);
  }
  return product;
}

/** `ids` are the ids that no product has. */
export function productNotFound(...ids: number[]): ApiError {
  return new ApiError(
    404,
    'PRODUCT_NOT_FOUND',
    `No product with id ${ids.join(', ')}`,
  );
}

export function skuTaken(sku: string): ApiError {
  return new ApiError(409, 'SKU_TAKEN', `SKU "${sku}" is taken`);
}

/** Lists the SKUs of products for an error message. */
export function quoteSkus(listed: Pick<Product, 'sku'>[]): string {
  return listed.map(({ sku }) => `"${sku}"`).join(', ');
}

/** Throws when any of the products is deactivated. */
export function requireActive(used: Pick<Product, 'sku' | 'active'>[]): void {
  const deactivated = used.filter(({ active }) => !active);
  if (deactivated.length > 0) {
    throw new ApiError(
      409,
      'PRODUCT_DEACTIVATED',
      `Deactivated products: ${quoteSkus(deactivated)}`,
    );
  }
}

/** Converts an SKU to its stored form, or throws when it is invalid. */
export function parseSku(input: string): string {
  return parseCode('SKU', input, MAX_SKU_LENGTH);
}

/** Converts a product name to its stored form, or throws when it is invalid. */
export function parseProductName(input: string): string {
  const name = input.trim();
  if (name.length < 1 || name.length > MAX_NAME_LENGTH) {
    throw validationError(
      `Product name must be 1 to ${MAX_NAME_LENGTH} characters long`,
    );
  }
  requireLatinText('a product name', name);
  return name;
}

/** Returns a unit, or throws when the value is not one. */
export function parseUnit(value: unknown): Product['unit'] {
  const units = products.unit.enumValues;
  const unit = units.find((name) => name === value);
  if (unit === undefined) {
    throw validationError(
      `"unit" must be one of: ${units.map((name) => `"${name}"`).join(', ')}`,
    );
  }
  return unit;
}
