import { randomUUID } from 'node:crypto';
import type { Agent } from './test-api.ts';

/** A valid receipt without its lines. */
export const RECEIPT = {
  reason: 'supplier_delivery',
  documentNumber: 'INV-1',
  documentDate: '2026-01-15',
};

/** The number and date of a paper, for a document of either kind. */
export const PAPER = { documentNumber: 'P-1', documentDate: '2026-01-15' };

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

/** Sends an issue, with a new idempotency key unless one is given. */
export function postIssue(
  agent: Agent,
  body: object,
  key: string = randomUUID(),
) {
  return agent.post('/issues').set('Idempotency-Key', key).send(body);
}

export function postCancellation(agent: Agent, documentId: number | string) {
  return agent.post(`/documents/${documentId}/cancellation`);
}

export function patchProduct(
  agent: Agent,
  id: number | string,
  changes: object,
) {
  return agent.patch(`/products/${id}`).send(changes);
}

/** Returns every product as the list shows it. */
export async function getProducts(agent: Agent) {
  return (await agent.get('/products')).body;
}

/** Records a receipt that brings one product into the inventory. */
export async function addStock(
  agent: Agent,
  productId: number,
  quantity: number,
): Promise<void> {
  const response = await postReceipt(agent, {
    reason: 'opening_stock',
    documentNumber: `STOCK-${productId}`,
    documentDate: '2026-01-01',
    lines: [{ productId, quantity }],
  });
  if (response.status !== 201) {
    throw new Error(`Stock was not added: ${response.text}`);
  }
}

/** Returns the stock of every product by SKU. */
export async function getStockBySku(
  agent: Agent,
): Promise<Record<string, number>> {
  const products = await getProducts(agent);
  return Object.fromEntries(
    products.map(({ sku, stock }: { sku: string; stock: number }) => [
      sku,
      stock,
    ]),
  );
}
