import { randomUUID } from 'node:crypto';
import type { Agent } from './test-api.ts';

/** A valid receipt without its lines. */
export const RECEIPT = {
  reason: 'supplier_delivery',
  documentNumber: 'INV-1',
  documentDate: '2026-01-15',
};

/** Creates a product, named after its SKU, and returns its id. */
export async function addProduct(
  agent: Agent,
  sku: string,
  unit = 'pcs',
): Promise<number> {
  const response = await agent.post('/products').send({ sku, name: sku, unit });
  if (response.status !== 201) {
    throw new Error(`Product ${sku} was not created: ${response.text}`);
  }
  return response.body.id;
}

/** Sends a receipt, with a new idempotency key unless one is given. */
export function postReceipt(
  agent: Agent,
  body: object,
  key: string = randomUUID(),
) {
  return agent.post('/receipts').set('Idempotency-Key', key).send(body);
}

/** Returns the stock of every product by SKU. */
export async function readStock(agent: Agent): Promise<Record<string, number>> {
  const { body } = await agent.get('/products');
  return Object.fromEntries(
    body.map(({ sku, stock }: { sku: string; stock: number }) => [sku, stock]),
  );
}
