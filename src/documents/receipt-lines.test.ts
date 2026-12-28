import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import {
  addProduct,
  getStockBySku,
  postReceipt,
  RECEIPT,
} from '../testing/inventory.ts';
import {
  type Agent,
  createTestApi,
  type TestApi,
} from '../testing/test-api.ts';

const UNKNOWN_ID = 999;

describe('quantities and products of a receipt', () => {
  let api: TestApi;
  let agent: Agent;
  let tea: number;
  let flour: number;

  beforeEach(async () => {
    api = createTestApi();
    agent = await api.signIn('taras');
    tea = await addProduct(agent, 'TEA', 'pcs');
    flour = await addProduct(agent, 'FLOUR', 'kg');
  });

  afterEach(() => {
    api.close();
  });

  function post(...lines: object[]) {
    return postReceipt(agent, { ...RECEIPT, lines });
  }

  test.each([1.005, 0.001, 2.5, 4.35, 999_999.999, 1_000_000])(
    'accepts %d kg',
    async (quantity) => {
      const response = await post({ productId: flour, quantity });

      expect(response.status).toBe(201);
      expect(response.body.lines[0].quantity).toBe(quantity);
      expect(await getStockBySku(agent)).toEqual({ FLOUR: quantity, TEA: 0 });
    },
  );

  test.each(['kg', 'g', 'l', 'ml', 'm'])(
    'accepts three decimal places for %s',
    async (unit) => {
      const productId = await addProduct(agent, 'OTHER', unit);

      expect((await post({ productId, quantity: 1.125 })).status).toBe(201);
    },
  );

  test('receipts of 0.1 and 0.2 give exactly 0.3', async () => {
    await post({ productId: flour, quantity: 0.1 });
    await postReceipt(agent, {
      ...RECEIPT,
      documentNumber: 'INV-2',
      lines: [{ productId: flour, quantity: 0.2 }],
    });

    expect(await getStockBySku(agent)).toEqual({ FLOUR: 0.3, TEA: 0 });
  });

  test.each([
    2.5555,
    0.0001,
    1_000_000.001,
    1_000_001,
    0,
    -1,
    '1',
    null,
    undefined,
  ])('refuses the quantity %j of a product in kg', async (quantity) => {
    const response = await post(
      { productId: tea, quantity: 1 },
      { productId: flour, quantity },
    );

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
    expect(await getStockBySku(agent)).toEqual({ FLOUR: 0, TEA: 0 });
  });

  test('refuses 1.5 pcs, names the SKU and saves no line', async () => {
    const response = await post(
      { productId: flour, quantity: 1 },
      { productId: tea, quantity: 1.5 },
    );

    expect(response.status).toBe(400);
    expect(response.body.error).toEqual({
      code: 'VALIDATION_ERROR',
      message: expect.stringContaining('TEA'),
    });
    expect(await getStockBySku(agent)).toEqual({ FLOUR: 0, TEA: 0 });
  });

  test('refuses an unknown product, names its id and saves no line', async () => {
    const response = await post(
      { productId: flour, quantity: 1 },
      { productId: UNKNOWN_ID, quantity: 1 },
    );

    expect(response.status).toBe(404);
    expect(response.body.error).toEqual({
      code: 'PRODUCT_NOT_FOUND',
      message: expect.stringContaining(String(UNKNOWN_ID)),
    });
    expect(await getStockBySku(agent)).toEqual({ FLOUR: 0, TEA: 0 });
  });

  test('reports an unknown product before a quantity that a unit does not allow', async () => {
    const response = await post(
      { productId: tea, quantity: 1.5 },
      { productId: UNKNOWN_ID, quantity: 1 },
    );

    expect(response.status).toBe(404);
  });

  test('reports invalid input before an unknown product', async () => {
    const response = await post(
      { productId: UNKNOWN_ID, quantity: 1 },
      { productId: tea, quantity: 0 },
    );

    expect(response.status).toBe(400);
  });
});
