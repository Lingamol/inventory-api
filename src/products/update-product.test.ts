import request from 'supertest';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import {
  addProduct,
  getProducts,
  patchProduct,
  postReceipt,
  RECEIPT,
} from '../testing/inventory.ts';
import {
  type Agent,
  createTestApi,
  type TestApi,
} from '../testing/test-api.ts';

describe('PATCH /products/:id', () => {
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

  test.each([
    ['the SKU', { sku: ' tea-2 ' }, { sku: 'TEA-2' }],
    ['the name', { name: ' Green tea ' }, { name: 'Green tea' }],
    ['the unit', { unit: 'kg' }, { unit: 'kg' }],
    ['the active flag', { active: false }, { active: false }],
    [
      'all fields',
      { sku: 'mint', name: 'Mint', unit: 'g', active: false },
      { sku: 'MINT', name: 'Mint', unit: 'g', active: false },
    ],
  ])('changes %s and keeps the rest', async (_case, body, changed) => {
    const response = await patchProduct(agent, tea, body);

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      id: tea,
      sku: 'TEA',
      name: 'TEA',
      unit: 'pcs',
      active: true,
      stock: 0,
      ...changed,
    });
    expect(await getProducts(agent)).toEqual([response.body]);
  });

  test.each([true, false])(
    'refuses the SKU of another product in any letter case when that product has active %s',
    async (active) => {
      const mint = await addProduct(agent, 'MINT');
      await patchProduct(agent, mint, { active });
      const before = await getProducts(agent);

      const response = await patchProduct(agent, tea, {
        name: 'Mint',
        sku: ' mint ',
      });

      expect(response.status).toBe(409);
      expect(response.body).toEqual({
        error: { code: 'SKU_TAKEN', message: 'SKU "MINT" is taken' },
      });
      expect(await getProducts(agent)).toEqual(before);
    },
  );

  test('a product may keep its own SKU', async () => {
    const response = await patchProduct(agent, tea, {
      sku: 'tea',
      name: 'Green tea',
    });

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({ sku: 'TEA', name: 'Green tea' });
  });

  test('a deactivated product can be corrected and activated again', async () => {
    await patchProduct(agent, tea, { active: false });

    const corrected = await patchProduct(agent, tea, {
      sku: 'TEA-2',
      name: 'Old tea',
    });
    const activated = await patchProduct(agent, tea, { active: true });

    expect(corrected.status).toBe(200);
    expect(corrected.body).toMatchObject({
      sku: 'TEA-2',
      name: 'Old tea',
      active: false,
    });
    expect(activated.status).toBe(200);
    expect(activated.body).toEqual({ ...corrected.body, active: true });
  });

  test('the SKU of a deactivated product stays taken for a new one', async () => {
    await patchProduct(agent, tea, { active: false });

    const response = await agent
      .post('/products')
      .send({ sku: 'tea', name: 'New tea', unit: 'pcs' });

    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe('SKU_TAKEN');
  });

  test('documents show the new name and SKU', async () => {
    const { body: receipt } = await postReceipt(agent, {
      ...RECEIPT,
      lines: [{ productId: tea, quantity: 1 }],
    });

    await patchProduct(agent, tea, { sku: 'TEA-2', name: 'Green tea' });

    const { body } = await agent.get(`/documents/${receipt.id}`);
    expect(body.lines[0].product).toEqual({
      id: tea,
      sku: 'TEA-2',
      name: 'Green tea',
      unit: 'pcs',
    });
  });

  test('an unknown id gets 404', async () => {
    const response = await patchProduct(agent, 999, { name: 'Green tea' });

    expect(response.status).toBe(404);
    expect(response.body.error).toEqual({
      code: 'PRODUCT_NOT_FOUND',
      message: 'No product with id 999',
    });
  });

  test.each(['0', '-1', '1.5', 'abc'])(
    'rejects the invalid id "%s"',
    async (id) => {
      const response = await patchProduct(agent, id, { name: 'Green tea' });

      expect(response.status).toBe(400);
      expect(response.body.error.code).toBe('VALIDATION_ERROR');
    },
  );

  test.each([
    ['no fields', {}],
    ['an array', []],
    ['an unknown field', { name: 'Green tea', stock: 5 }],
    ['an SKU that is not a string', { name: 'Green tea', sku: 123 }],
    ['an SKU with a forbidden character', { name: 'Green tea', sku: 'TEA#1' }],
    ['a name that is not a string', { sku: 'TEA-2', name: null }],
    ['a name of spaces', { sku: 'TEA-2', name: '  ' }],
    ['a Cyrillic name', { sku: 'TEA-2', name: 'Чай' }],
    ['an unknown unit', { name: 'Green tea', unit: 'box' }],
    ['an active flag that is not a boolean', { name: 'Green tea', active: 0 }],
  ])('rejects %s and changes nothing', async (_case, body) => {
    const before = await getProducts(agent);

    const response = await patchProduct(agent, tea, body);

    expect(response.status).toBe(400);
    expect(response.body).toEqual({
      error: { code: 'VALIDATION_ERROR', message: expect.any(String) },
    });
    expect(await getProducts(agent)).toEqual(before);
  });

  test('rejects a request without a body', async () => {
    const response = await agent.patch(`/products/${tea}`);

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
  });

  test('an admin can change a product', async () => {
    const admin = await api.signIn('olena', 'admin');

    const response = await patchProduct(admin, tea, { name: 'Green tea' });

    expect(response.status).toBe(200);
  });

  test('a request without a session gets 401 and changes nothing', async () => {
    const before = await getProducts(agent);

    const response = await patchProduct(request.agent(api.app), tea, {
      name: 'Green tea',
    });

    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe('UNAUTHENTICATED');
    expect(await getProducts(agent)).toEqual(before);
  });
});
