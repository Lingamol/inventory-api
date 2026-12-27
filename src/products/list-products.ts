import type { Database } from '../db/database.ts';
import { products } from '../db/schema.ts';
import { type Product, productColumns } from './product.ts';

/** Compares letters without regard to case, which SQLite does only for ASCII. */
const nameOrder = new Intl.Collator('en', { sensitivity: 'accent' });

/** Returns all products in alphabetical order by name, then by id. */
export function listProducts(db: Database): Product[] {
  return db
    .select(productColumns)
    .from(products)
    .all()
    .sort((a, b) => nameOrder.compare(a.name, b.name) || a.id - b.id);
}
