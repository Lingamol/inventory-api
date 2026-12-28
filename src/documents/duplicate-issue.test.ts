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

describe('duplicate papers in POST /issues', () => {
  let api: TestApi;
  let agent: Agent;
  let lines: object[];

  beforeEach(async () => {
    api = createTestApi();
    agent = await api.signIn('taras');
    const tea = await addProduct(agent, 'TEA');
    await addStock(agent, tea, 3);
    lines = [{ productId: tea, quantity: 3 }];
  });

  afterEach(() => {
    api.close();
  });

  test('an issue with the paper of another issue is refused', async () => {
    const body = { ...PAPER, reason: 'sale', lines };
    const first = await postIssue(agent, body);

    const response = await postIssue(agent, { ...body, documentNumber: 'p-1' });

    expect(response.status).toBe(409);
    expect(response.body.error).toEqual({
      code: 'DUPLICATE_DOCUMENT',
      message: expect.stringMatching(new RegExp(`\\b${first.body.id}\\b`)),
    });
  });

  test.each([
    ['an issue', 'a receipt', postIssue, postReceipt],
    ['a receipt', 'an issue', postReceipt, postIssue],
  ])(
    '%s with the paper of %s is accepted',
    async (_second, _first, postSecond, postFirst) => {
      const body = { ...PAPER, reason: 'other', note: 'Same', lines };
      const first = await postFirst(agent, body);

      const response = await postSecond(agent, body);

      expect([first.status, response.status]).toEqual([201, 201]);
      expect(await getStockBySku(agent)).toEqual({ TEA: 3 });
    },
  );

  test('issues without a document number are never duplicates', async () => {
    const one = lines.map((line) => ({ ...line, quantity: 1 }));

    const first = await postIssue(agent, { reason: 'damage', lines: one });
    const second = await postIssue(agent, { reason: 'damage', lines: one });

    expect([first.status, second.status]).toEqual([201, 201]);
    expect(second.body.id).not.toBe(first.body.id);
    expect(await getStockBySku(agent)).toEqual({ TEA: 1 });
  });
});
