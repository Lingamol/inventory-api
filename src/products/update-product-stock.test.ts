import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import {
  addProduct,
  addStock,
  getProducts,
  patchProduct,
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

describe('movements and stock in PATCH /products/:id', () => {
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

  test('a product with movements keeps its unit', async () => {
    await addStock(agent, tea, 2);

    const response = await patchProduct(agent, tea, {
      sku: 'TEA-2',
      name: 'New',
      unit: 'kg',
    });

    expect(response.status).toBe(409);
    expect(response.body.error).toEqual({
      code: 'UNIT_LOCKED',
      message: expect.stringContaining('"TEA"'),
    });
    expect(await getProducts(agent)).toEqual([
      { id: tea, sku: 'TEA', name: 'TEA', unit: 'pcs', active: true, stock: 2 },
    ]);
  });

  test('the unit stays locked when all documents are cancelled', async () => {
    const { body: receipt } = await postReceipt(agent, {
      ...RECEIPT,
      lines: [{ productId: tea, quantity: 2 }],
    });
    await postCancellation(agent, receipt.id);

    const response = await patchProduct(agent, tea, { unit: 'kg' });

    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe('UNIT_LOCKED');
  });

  test('the current unit is accepted on a product with movements', async () => {
    await addStock(agent, tea, 2);

    const response = await patchProduct(agent, tea, {
      unit: 'pcs',
      name: 'Green tea',
    });

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({
      name: 'Green tea',
      unit: 'pcs',
      stock: 2,
    });
  });

  test('movements of another product do not lock the unit', async () => {
    await addStock(agent, await addProduct(agent, 'MINT'), 2);

    const response = await patchProduct(agent, tea, { unit: 'kg' });

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({ unit: 'kg', stock: 0 });
  });

  test('a product with stock cannot be deactivated', async () => {
    await addStock(agent, tea, 2);

    const response = await patchProduct(agent, tea, {
      name: 'Old tea',
      active: false,
    });

    expect(response.status).toBe(409);
    expect(response.body.error).toEqual({
      code: 'PRODUCT_HAS_STOCK',
      message: expect.stringContaining('"TEA"'),
    });
    expect(await getProducts(agent)).toEqual([
      { id: tea, sku: 'TEA', name: 'TEA', unit: 'pcs', active: true, stock: 2 },
    ]);
  });

  test('a product can be deactivated once its stock is used up', async () => {
    await addStock(agent, tea, 2);
    await postIssue(agent, {
      reason: 'sale',
      lines: [{ productId: tea, quantity: 2 }],
    });

    const response = await patchProduct(agent, tea, { active: false });

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({ active: false, stock: 0 });
    expect(await getProducts(agent)).toEqual([response.body]);
  });

  test('a product with stock accepts "active": true', async () => {
    await addStock(agent, tea, 2);

    const response = await patchProduct(agent, tea, { active: true });

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({ active: true, stock: 2 });
  });
});
