import { randomUUID } from 'node:crypto';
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

describe('duplicate papers in POST /receipts', () => {
  let api: TestApi;
  let agent: Agent;
  let body: { [field: string]: unknown; lines: object[] };

  beforeEach(async () => {
    api = createTestApi();
    agent = await api.signIn('taras');
    const tea = await addProduct(agent, 'TEA');
    body = { ...RECEIPT, lines: [{ productId: tea, quantity: 3 }] };
  });

  afterEach(() => {
    api.close();
  });

  test('the same paper is refused, even with other lines and from another employee', async () => {
    const first = await postReceipt(agent, body);
    const colleague = await api.signIn('olena');
    const coffee = await addProduct(agent, 'COFFEE');

    const response = await postReceipt(colleague, {
      ...body,
      note: 'Again',
      lines: [{ productId: coffee, quantity: 5 }],
    });

    expect(first.status).toBe(201);
    expect(response.status).toBe(409);
    expect(response.body.error).toEqual({
      code: 'DUPLICATE_DOCUMENT',
      message: expect.stringMatching(new RegExp(`\\b${first.body.id}\\b`)),
    });
    expect(await getStockBySku(agent)).toEqual({ COFFEE: 0, TEA: 3 });
  });

  test('the letter case of the document number does not matter', async () => {
    await postReceipt(agent, body);

    const response = await postReceipt(agent, {
      ...body,
      documentNumber: 'inv-1',
    });

    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe('DUPLICATE_DOCUMENT');
    expect(await getStockBySku(agent)).toEqual({ TEA: 3 });
  });

  test.each([
    ['reason', { reason: 'customer_return' }],
    ['document number', { documentNumber: 'INV-2' }],
    ['document date', { documentDate: '2026-01-14' }],
  ])('a receipt with another %s is accepted', async (_field, changes) => {
    await postReceipt(agent, body);

    const response = await postReceipt(agent, { ...body, ...changes });

    expect(response.status).toBe(201);
    expect(await getStockBySku(agent)).toEqual({ TEA: 6 });
  });

  test('a confirmed duplicate is recorded with the key that was refused', async () => {
    const first = await postReceipt(agent, body);
    const key = randomUUID();
    const refused = await postReceipt(agent, body, key);

    const response = await postReceipt(
      agent,
      { ...body, confirmDuplicate: true },
      key,
    );

    expect(refused.status).toBe(409);
    expect(response.status).toBe(201);
    expect(response.body.id).not.toBe(first.body.id);
    expect(await getStockBySku(agent)).toEqual({ TEA: 6 });
  });

  test('"confirmDuplicate": false does not confirm', async () => {
    await postReceipt(agent, body);

    const response = await postReceipt(agent, {
      ...body,
      confirmDuplicate: false,
    });

    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe('DUPLICATE_DOCUMENT');
  });

  test.each(['true', 1, null])(
    '"confirmDuplicate": %j is refused',
    async (confirmDuplicate) => {
      const response = await postReceipt(agent, { ...body, confirmDuplicate });

      expect(response.status).toBe(400);
      expect(response.body.error.code).toBe('VALIDATION_ERROR');
      expect(await getStockBySku(agent)).toEqual({ TEA: 0 });
    },
  );

  test('a confirmation does not skip the other checks', async () => {
    const lines = [{ productId: 999, quantity: 1 }];

    const response = await postReceipt(agent, {
      ...body,
      lines,
      confirmDuplicate: true,
    });

    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe('PRODUCT_NOT_FOUND');
  });

  test('a confirmation does not allow a reused key', async () => {
    const key = randomUUID();
    await postReceipt(agent, body, key);

    const response = await postReceipt(
      agent,
      { ...body, note: 'Again', confirmDuplicate: true },
      key,
    );

    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe('IDEMPOTENCY_KEY_REUSED');
    expect(await getStockBySku(agent)).toEqual({ TEA: 3 });
  });

  test.each([
    [undefined, true],
    [true, undefined],
    [true, true],
  ])(
    'a repeat returns the existing document when "confirmDuplicate" is first %s, then %s',
    async (before, after) => {
      const key = randomUUID();
      const first = await postReceipt(
        agent,
        { ...body, confirmDuplicate: before },
        key,
      );

      const response = await postReceipt(
        agent,
        { ...body, confirmDuplicate: after },
        key,
      );

      expect(first.status).toBe(201);
      expect(response.status).toBe(200);
      expect(response.body).toEqual(first.body);
      expect(await getStockBySku(agent)).toEqual({ TEA: 3 });
    },
  );

  test('a quantity not allowed for the unit is reported before a duplicate', async () => {
    await postReceipt(agent, body);
    const lines = [{ ...body.lines[0], quantity: 1.5 }];

    const response = await postReceipt(agent, { ...body, lines });

    expect(response.status).toBe(400);
  });

  test('of two parallel receipts with the same paper, one is recorded', async () => {
    const responses = await Promise.all([
      postReceipt(agent, body),
      postReceipt(agent, body),
    ]);

    expect(responses.map(({ status }) => status).sort()).toEqual([201, 409]);
    expect(await getStockBySku(agent)).toEqual({ TEA: 3 });
  });
});
