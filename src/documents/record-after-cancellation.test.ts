import { randomUUID } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import {
  addProduct,
  addStock,
  getStockBySku,
  PAPER,
  postCancellation,
  postIssue,
  postReceipt,
} from '../testing/inventory.ts';
import {
  type Agent,
  createTestApi,
  type TestApi,
} from '../testing/test-api.ts';

// The stock is 10 before each test.
describe.each([
  ['receipt', postReceipt, 14],
  ['issue', postIssue, 6],
] as const)('recording after a cancelled %s', (_kind, post, corrected) => {
  let api: TestApi;
  let agent: Agent;
  let tea: number;

  beforeEach(async () => {
    api = createTestApi();
    agent = await api.signIn('taras');
    tea = await addProduct(agent, 'TEA');
    await addStock(agent, tea, 10);
  });

  afterEach(() => {
    api.close();
  });

  function paper(quantity: number) {
    return {
      reason: 'other',
      note: 'Same',
      ...PAPER,
      lines: [{ productId: tea, quantity }],
    };
  }

  test('the corrected document can have the same paper', async () => {
    const wrong = await post(agent, paper(3));
    await postCancellation(agent, wrong.body.id);

    const response = await post(agent, paper(4));

    expect(response.status).toBe(201);
    expect(response.body.id).not.toBe(wrong.body.id);
    expect(await getStockBySku(agent)).toEqual({ TEA: corrected });
  });

  test('the paper is still refused while another document has it', async () => {
    const first = await post(agent, paper(3));
    const second = await post(agent, { ...paper(3), confirmDuplicate: true });
    await postCancellation(agent, first.body.id);

    const response = await post(agent, paper(4));

    expect(response.status).toBe(409);
    expect(response.body.error).toEqual({
      code: 'DUPLICATE_DOCUMENT',
      message: expect.stringMatching(new RegExp(`\\b${second.body.id}\\b`)),
    });
  });

  test('a repeat returns the cancelled document and records nothing', async () => {
    const key = randomUUID();
    const first = await post(agent, paper(3), key);
    const cancelled = await postCancellation(agent, first.body.id);

    const response = await post(agent, paper(3), key);

    expect(response.status).toBe(200);
    expect(response.body).toEqual(cancelled.body);
    expect(response.body.cancelledBy.username).toBe('taras');
    expect(await getStockBySku(agent)).toEqual({ TEA: 10 });
  });
});
