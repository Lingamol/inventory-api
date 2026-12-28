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

const KEY = '3f2b8c1e-7d4a-4e9b-a1c5-6d8e9f0a1b2c';

describe('Idempotency-Key of POST /receipts', () => {
  let api: TestApi;
  let agent: Agent;
  let tea: number;
  let flour: number;
  let body: { [field: string]: unknown; lines: object[] };

  beforeEach(async () => {
    api = createTestApi();
    agent = await api.signIn('taras');
    tea = await addProduct(agent, 'TEA', 'pcs');
    flour = await addProduct(agent, 'FLOUR', 'kg');
    body = {
      ...RECEIPT,
      note: 'Two boxes',
      lines: [
        { productId: tea, quantity: 3 },
        { productId: flour, quantity: 1.005 },
      ],
    };
  });

  afterEach(() => {
    api.close();
  });

  test('a missing key is refused', async () => {
    const response = await agent.post('/receipts').send(body);

    expect(response.status).toBe(400);
    expect(response.body.error).toEqual({
      code: 'VALIDATION_ERROR',
      message: expect.stringContaining('Idempotency-Key'),
    });
    expect(await getStockBySku(agent)).toEqual({ FLOUR: 0, TEA: 0 });
  });

  test.each(['', 'abc', KEY.slice(1), `${KEY}0`, KEY.replaceAll('-', '')])(
    'the key "%s", which is not a UUID, is refused',
    async (key) => {
      const response = await postReceipt(agent, body, key);

      expect(response.status).toBe(400);
      expect(response.body.error.code).toBe('VALIDATION_ERROR');
      expect(await getStockBySku(agent)).toEqual({ FLOUR: 0, TEA: 0 });
    },
  );

  test('a repeated request returns the existing document', async () => {
    const first = await postReceipt(agent, body, KEY);

    const second = await postReceipt(agent, body, KEY);

    expect(first.status).toBe(201);
    expect(second.status).toBe(200);
    expect(second.body).toEqual(first.body);
    expect(await getStockBySku(agent)).toEqual({ FLOUR: 1.005, TEA: 3 });
  });

  test('requests are compared after normalization', async () => {
    const first = await postReceipt(agent, body, KEY);

    const second = await postReceipt(
      agent,
      { ...body, documentNumber: ' inv-1 ', note: ' Two boxes ' },
      KEY.toUpperCase(),
    );

    expect(second.status).toBe(200);
    expect(second.body).toEqual(first.body);
  });

  test('an empty note is the same as no note', async () => {
    await postReceipt(agent, { ...body, note: undefined }, KEY);

    const second = await postReceipt(agent, { ...body, note: ' ' }, KEY);

    expect(second.status).toBe(200);
  });

  test('two parallel requests with one key create one document', async () => {
    const responses = await Promise.all([
      postReceipt(agent, body, KEY),
      postReceipt(agent, body, KEY),
    ]);

    expect(responses.map(({ status }) => status).sort()).toEqual([200, 201]);
    expect(responses[0]?.body).toEqual(responses[1]?.body);
    expect(await getStockBySku(agent)).toEqual({ FLOUR: 1.005, TEA: 3 });
  });

  test.each<[string, (sent: typeof body) => object]>([
    ['another reason', () => ({ reason: 'customer_return' })],
    ['another document number', () => ({ documentNumber: 'INV-2' })],
    ['another document date', () => ({ documentDate: '2026-01-14' })],
    ['another note', () => ({ note: 'Three boxes' })],
    ['no note', () => ({ note: undefined })],
    [
      'another quantity',
      ({ lines }) => ({ lines: [{ ...lines[0], quantity: 4 }, lines[1]] }),
    ],
    [
      'products swapped between quantities',
      ({ lines }) => ({
        lines: [
          { ...lines[1], quantity: 3 },
          { ...lines[0], quantity: 1.005 },
        ],
      }),
    ],
    ['fewer lines', ({ lines }) => ({ lines: [lines[0]] })],
    [
      'lines in another order',
      ({ lines }) => ({ lines: [lines[1], lines[0]] }),
    ],
  ])('the same key with %s is refused', async (_case, change) => {
    await postReceipt(agent, body, KEY);

    const response = await postReceipt(
      agent,
      { ...body, ...change(body) },
      KEY,
    );

    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe('IDEMPOTENCY_KEY_REUSED');
    expect(await getStockBySku(agent)).toEqual({ FLOUR: 1.005, TEA: 3 });
  });

  test('the same key with one more line is refused', async () => {
    await postReceipt(agent, { ...body, lines: body.lines.slice(0, 1) }, KEY);

    const response = await postReceipt(agent, body, KEY);

    expect(response.status).toBe(409);
    expect(await getStockBySku(agent)).toEqual({ FLOUR: 0, TEA: 3 });
  });

  test('the key of another employee is refused', async () => {
    await postReceipt(agent, body, KEY);
    const colleague = await api.signIn('olena');

    const response = await postReceipt(colleague, body, KEY);

    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe('IDEMPOTENCY_KEY_REUSED');
    expect(await getStockBySku(agent)).toEqual({ FLOUR: 1.005, TEA: 3 });
  });

  test('a failed request does not use up its key', async () => {
    const lines = [{ productId: 999, quantity: 1 }];
    const failed = await postReceipt(agent, { ...body, lines }, KEY);

    const response = await postReceipt(agent, body, KEY);

    expect(failed.status).toBe(404);
    expect(response.status).toBe(201);
  });

  test('a reused key is reported before an unknown product', async () => {
    await postReceipt(agent, body, KEY);
    const lines = [{ productId: 999, quantity: 1 }];

    const response = await postReceipt(agent, { ...body, lines }, KEY);

    expect(response.status).toBe(409);
  });

  test('invalid input is reported before a reused key', async () => {
    await postReceipt(agent, body, KEY);

    const response = await postReceipt(agent, { ...body, reason: 'x' }, KEY);

    expect(response.status).toBe(400);
  });
});
