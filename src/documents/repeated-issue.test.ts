import { randomUUID } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import {
  addProduct,
  addStock,
  getStockBySku,
  PAPER,
  postIssue,
  postReceipt,
} from '../testing/inventory.ts';
import {
  type Agent,
  createTestApi,
  type TestApi,
} from '../testing/test-api.ts';

describe('Idempotency-Key of POST /issues', () => {
  let api: TestApi;
  let agent: Agent;
  let key: string;
  let lines: object[];

  beforeEach(async () => {
    api = createTestApi();
    agent = await api.signIn('taras');
    key = randomUUID();
    const tea = await addProduct(agent, 'TEA');
    await addStock(agent, tea, 3);
    lines = [{ productId: tea, quantity: 3 }];
  });

  afterEach(() => {
    api.close();
  });

  test('a missing key is refused', async () => {
    const response = await agent
      .post('/issues')
      .send({ reason: 'sale', lines });

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
    expect(await getStockBySku(agent)).toEqual({ TEA: 3 });
  });

  test('a repeat succeeds after the first issue used up all the stock', async () => {
    const first = await postIssue(agent, { reason: 'sale', lines }, key);

    const second = await postIssue(agent, { reason: 'sale', lines }, key);

    expect(first.status).toBe(201);
    expect(second.status).toBe(200);
    expect(second.body).toEqual(first.body);
    expect(await getStockBySku(agent)).toEqual({ TEA: 0 });
  });

  test('two parallel requests with one key create one document', async () => {
    const responses = await Promise.all([
      postIssue(agent, { reason: 'sale', lines }, key),
      postIssue(agent, { reason: 'sale', lines }, key),
    ]);

    expect(responses.map(({ status }) => status).sort()).toEqual([200, 201]);
    expect(await getStockBySku(agent)).toEqual({ TEA: 0 });
  });

  test.each([
    ['another reason', { reason: 'loss' }],
    ['a document number and date', PAPER],
  ])('the same key with %s is refused', async (_case, changes) => {
    await postIssue(agent, { reason: 'sale', lines }, key);

    const response = await postIssue(
      agent,
      { reason: 'sale', lines, ...changes },
      key,
    );

    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe('IDEMPOTENCY_KEY_REUSED');
  });

  // The reason "other" exists for both kinds, so only the kind differs.
  test.each([
    ['a receipt', 'an issue', postReceipt, postIssue, 6],
    ['an issue', 'a receipt', postIssue, postReceipt, 0],
  ])(
    'the key of %s is refused for %s with the same data',
    async (_first, _second, postFirst, postSecond, stock) => {
      const body = { ...PAPER, reason: 'other', note: 'Same', lines };
      const first = await postFirst(agent, body, key);

      const response = await postSecond(agent, body, key);

      expect(first.status).toBe(201);
      expect(response.status).toBe(409);
      expect(response.body.error.code).toBe('IDEMPOTENCY_KEY_REUSED');
      expect(await getStockBySku(agent)).toEqual({ TEA: stock });
    },
  );
});
