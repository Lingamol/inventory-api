import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import {
  addProduct,
  postReceipt,
  RECEIPT,
  readStock,
} from '../testing/inventory.ts';
import {
  type Agent,
  createTestApi,
  type TestApi,
} from '../testing/test-api.ts';

describe('POST /receipts', () => {
  let api: TestApi;
  let agent: Agent;
  let tea: number;

  beforeEach(async () => {
    api = createTestApi();
    agent = await api.signIn('taras');
    tea = await addProduct(agent, 'TEA');
  });

  afterEach(() => {
    api.close();
  });

  test('records a receipt with several products', async () => {
    const flour = await addProduct(agent, 'FLOUR', 'kg');
    const before = Date.now();

    const response = await postReceipt(agent, {
      ...RECEIPT,
      note: 'Two boxes',
      lines: [
        { productId: flour, quantity: 2.5 },
        { productId: tea, quantity: 10 },
      ],
    });

    expect(response.status).toBe(201);
    expect(response.body).toEqual({
      id: expect.any(Number),
      kind: 'receipt',
      reason: 'supplier_delivery',
      documentNumber: 'INV-1',
      documentDate: '2026-01-15',
      note: 'Two boxes',
      recordedBy: { id: expect.any(Number), username: 'taras' },
      recordedAt: expect.stringMatching(/^\d{4}-\d\d-\d\dT[\d:.]+Z$/),
      cancelledBy: null,
      cancelledAt: null,
      lines: [
        {
          movementId: expect.any(Number),
          product: { id: flour, sku: 'FLOUR', name: 'FLOUR', unit: 'kg' },
          quantity: 2.5,
        },
        {
          movementId: expect.any(Number),
          product: { id: tea, sku: 'TEA', name: 'TEA', unit: 'pcs' },
          quantity: 10,
        },
      ],
    });
    const recordedAt = Date.parse(response.body.recordedAt);
    expect(recordedAt).toBeGreaterThanOrEqual(before);
    expect(recordedAt).toBeLessThanOrEqual(Date.now());
    expect(await readStock(agent)).toEqual({ FLOUR: 2.5, TEA: 10 });
  });
});
