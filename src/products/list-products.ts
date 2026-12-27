import type { Database } from '../db/database.ts';
import { products } from '../db/schema.ts';
import { type Product, productColumns } from './product.ts';
import { fromThousandths } from './quantity.ts';
import { readStock } from './stock.ts';

/** Compares letters without regard to case, which SQLite does only for ASCII. */
const nameOrder = new Intl.Collator('en', { sensitivity: 'accent' });

/** Returns all products in alphabetical order by name, then by id. */
export function listProducts(db: Database): Product[] {
  const stock = readStock(db);
  return db
    .select(productColumns)
    .from(products)
    .all()
    .map((product) => ({
      ...product,
      stock: fromThousandths(stock.get(product.id) ?? 0),
    }))
    .sort((a, b) => nameOrder.compare(a.name, b.name) || a.id - b.id);
}
