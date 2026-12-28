import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import {
  addProduct,
  addStock,
  getStockBySku,
  postCancellation,
  postIssue,
  postReceipt,
  RECEIPT,
} from '../testing/inventory.ts';
import {
  type Agent,
  createTestApi,
  type TestApi,
} from '../testing/test-api.ts';

describe('stock in POST /documents/:id/cancellation', () => {
  let api: TestApi;
  let agent: Agent;
  let tea: number;
  let flour: number;
  let salt: number;
  let receiptId: number;

  beforeEach(async () => {
    api = createTestApi();
    agent = await api.signIn('taras');
    tea = await addProduct(agent, 'TEA');
    flour = await addProduct(agent, 'FLOUR', 'kg');
    salt = await addProduct(agent, 'SALT');
    await addStock(agent, tea, 2);
    const receipt = await postReceipt(agent, {
      ...RECEIPT,
      lines: [
        { productId: tea, quantity: 3 },
        { productId: flour, quantity: 0.3 },
        { productId: salt, quantity: 1 },
      ],
    });
    receiptId = receipt.body.id;
  });

  afterEach(() => {
    api.close();
  });

  function issue(...lines: object[]) {
    return postIssue(agent, { reason: 'sale', lines });
  }

  test('a cancellation that would make stock negative is refused and changes no line', async () => {
    await issue(
      { productId: tea, quantity: 2 },
      { productId: flour, quantity: 0.001 },
      { productId: salt, quantity: 1 },
    );
    const { body: before } = await agent.get(`/documents/${receiptId}`);

    const response = await postCancellation(agent, receiptId);

    expect(response.status).toBe(409);
    expect(response.body.error).toEqual({
      code: 'INSUFFICIENT_STOCK',
      message: expect.stringMatching(/FLOUR.*SALT/),
    });
    expect(response.body.error.message).not.toContain('TEA');
    expect(await getStockBySku(agent)).toEqual({
      FLOUR: 0.299,
      SALT: 0,
      TEA: 3,
    });
    const { body: after } = await agent.get(`/documents/${receiptId}`);
    expect(after).toEqual(before);
    expect(after.cancelledAt).toBeNull();
  });

  test('cancelling a receipt removes its quantities from stock', async () => {
    const response = await postCancellation(agent, receiptId);

    expect(response.status).toBe(200);
    expect(await getStockBySku(agent)).toEqual({ FLOUR: 0, SALT: 0, TEA: 2 });
  });

  test('cancelling an issue returns its quantities to stock', async () => {
    const { body: document } = await issue(
      { productId: tea, quantity: 5 },
      { productId: flour, quantity: 0.1 },
    );

    const response = await postCancellation(agent, document.id);

    expect(response.status).toBe(200);
    expect(await getStockBySku(agent)).toEqual({ FLOUR: 0.3, SALT: 1, TEA: 5 });
  });

  test('an issue cannot take the products of a cancelled receipt', async () => {
    await postCancellation(agent, receiptId);

    const more = await issue({ productId: tea, quantity: 3 });
    const exact = await issue({ productId: tea, quantity: 2 });

    expect(more.status).toBe(409);
    expect(more.body.error.code).toBe('INSUFFICIENT_STOCK');
    expect(exact.status).toBe(201);
  });

  test('a refused cancellation succeeds after the issue is cancelled', async () => {
    const { body: sale } = await issue({ productId: salt, quantity: 1 });
    const refused = await postCancellation(agent, receiptId);
    await postCancellation(agent, sale.id);

    const response = await postCancellation(agent, receiptId);

    expect(refused.status).toBe(409);
    expect(response.status).toBe(200);
    expect(await getStockBySku(agent)).toEqual({ FLOUR: 0, SALT: 0, TEA: 2 });
  });
});
