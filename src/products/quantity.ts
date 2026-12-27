import { validationError } from '../errors.ts';
import type { Product } from './product.ts';

const MAX_QUANTITY = 1_000_000;

/** Quantities are stored as a whole number of these parts of a unit. */
const PARTS_PER_UNIT = 1000;

/**
 * Converts a quantity to the integer number of thousandths that is stored, or
 * throws when no unit allows it. `requireAllowedByUnit` checks the actual unit.
 */
export function parseQuantity(value: unknown): number {
  if (typeof value === 'number' && value > 0 && value <= MAX_QUANTITY) {
    const thousandths = Math.round(value * PARTS_PER_UNIT);
    // Compared after converting back, because 1.005 * 1000 is not a whole number.
    if (fromThousandths(thousandths) === value) {
      return thousandths;
    }
  }
  throw validationError(
    `"quantity" must be a number greater than 0 and at most ${MAX_QUANTITY}, with up to three decimal places`,
  );
}

/** Converts a stored quantity to the number that responses show. */
export function fromThousandths(thousandths: number): number {
  return thousandths / PARTS_PER_UNIT;
}

/** Throws when the unit of a product does not allow a stored quantity. */
export function requireAllowedByUnit(
  product: Pick<Product, 'sku' | 'unit'>,
  thousandths: number,
): void {
  if (product.unit === 'pcs' && thousandths % PARTS_PER_UNIT !== 0) {
    throw validationError(
      `The quantity of product "${product.sku}" must be a whole number`,
    );
  }
}
