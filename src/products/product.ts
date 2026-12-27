import { products } from '../db/schema.ts';
import { validationError } from '../errors.ts';

const MAX_SKU_LENGTH = 32;
const MAX_NAME_LENGTH = 200;

/** A product as responses show it. */
export type Product = Pick<
  typeof products.$inferSelect,
  'id' | 'sku' | 'name' | 'unit' | 'active'
>;

export const productColumns = {
  id: products.id,
  sku: products.sku,
  name: products.name,
  unit: products.unit,
  active: products.active,
};

/** Converts an SKU to its stored form, or throws when it is invalid. */
export function parseSku(input: string): string {
  const sku = input.trim().toUpperCase();
  if (!/^[A-Z0-9._/-]+$/.test(sku) || sku.length > MAX_SKU_LENGTH) {
    throw validationError(
      `SKU must be 1 to ${MAX_SKU_LENGTH} characters from A-Z, 0-9, ".", "_", "-" and "/"`,
    );
  }
  return sku;
}

/** Converts a product name to its stored form, or throws when it is invalid. */
export function parseProductName(input: string): string {
  const name = input.trim();
  if (name.length < 1 || name.length > MAX_NAME_LENGTH) {
    throw validationError(
      `Product name must be 1 to ${MAX_NAME_LENGTH} characters long`,
    );
  }
  if (hasNonLatinLetter(name)) {
    throw validationError('Letters in a product name must be Latin');
  }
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

/**
 * Tells whether a text has a letter of another script. Letters and accents that
 * scripts share, such as the micro sign and combining accents, do not count.
 */
function hasNonLatinLetter(text: string): boolean {
  return /(?![\p{Script=Latin}\p{Script=Common}\p{Script=Inherited}])[\p{L}\p{M}]/u.test(
    text,
  );
}
