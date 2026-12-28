import { randomUUID } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import {
  addProduct,
  addStock,
  postIssue,
  readStock,
} from '../testing/inventory.ts';
import {
  type Agent,
  createTestApi,
  type TestApi,
} from '../testing/test-api.ts';

describe('stock in POST /issues', () => {
  let api: TestApi;
  let agent: Agent;
  let tea: number;
  let flour: number;
  let salt: number;

  beforeEach(async () => {
    api = createTestApi();
    agent = await api.signIn('taras');
    tea = await addProduct(agent, 'TEA');
    flour = await addProduct(agent, 'FLOUR', 'kg');
    salt = await addProduct(agent, 'SALT');
    await addStock(agent, tea, 3);
    await addStock(agent, flour, 0.3);
  });

  afterEach(() => {
    api.close();
  });

  function issue(...lines: object[]) {
    return postIssue(agent, { reason: 'sale', lines });
  }

  test('an issue of exactly the stock succeeds', async () => {
    const first = await issue({ productId: flour, quantity: 0.1 });
    const second = await issue(
      { productId: flour, quantity: 0.2 },
      { productId: tea, quantity: 3 },
    );

    expect([first.status, second.status]).toEqual([201, 201]);
    expect(await readStock(agent)).toEqual({ FLOUR: 0, SALT: 0, TEA: 0 });
  });

  test('an issue of more than the stock is refused and saves no line', async () => {
    const response = await issue(
      { productId: tea, quantity: 1 },
      { productId: flour, quantity: 0.301 },
    );

    expect(response.status).toBe(409);
    expect(response.body.error).toEqual({
      code: 'INSUFFICIENT_STOCK',
      message: expect.stringContaining('FLOUR'),
    });
    expect(response.body.error.message).not.toContain('TEA');
    expect(await readStock(agent)).toEqual({ FLOUR: 0.3, SALT: 0, TEA: 3 });
  });

  test('the message names every product without enough stock', async () => {
    const response = await issue(
      { productId: tea, quantity: 4 },
      { productId: flour, quantity: 0.3 },
      { productId: salt, quantity: 1 },
    );

    expect(response.status).toBe(409);
    expect(response.body.error.message).toContain('TEA');
    expect(response.body.error.message).toContain('SALT');
    expect(response.body.error.message).not.toContain('FLOUR');
    expect(await readStock(agent)).toEqual({ FLOUR: 0.3, SALT: 0, TEA: 3 });
  });

  test('of two parallel issues of the last item, exactly one succeeds', async () => {
    await issue({ productId: tea, quantity: 2 });
    const colleague = await api.signIn('olena');
    const last = { reason: 'sale', lines: [{ productId: tea, quantity: 1 }] };

    const responses = await Promise.all([
      postIssue(agent, last),
      postIssue(colleague, last),
    ]);

    expect(responses.map(({ status }) => status).sort()).toEqual([201, 409]);
    expect(await readStock(agent)).toEqual({ FLOUR: 0.3, SALT: 0, TEA: 0 });
  });

  test('a refused issue does not use up its key', async () => {
    const key = randomUUID();
    const body = { reason: 'sale', lines: [{ productId: salt, quantity: 1 }] };
    const refused = await postIssue(agent, body, key);
    await addStock(agent, salt, 1);

    const response = await postIssue(agent, body, key);

    expect(refused.status).toBe(409);
    expect(response.status).toBe(201);
  });

  test.each([
    ['an unknown product', 404, { productId: 999, quantity: 1 }],
    ['a quantity the unit does not allow', 400, { quantity: 1.5 }],
  ])(
    '%s is reported before insufficient stock',
    async (_case, status, line) => {
      const response = await issue(
        { productId: flour, quantity: 5 },
        { productId: salt, ...line },
      );

      expect(response.status).toBe(status);
    },
  );

  test('a duplicate paper is reported before insufficient stock', async () => {
    const body = {
      reason: 'sale',
      documentNumber: 'TILL-1',
      documentDate: '2026-01-15',
      lines: [{ productId: tea, quantity: 3 }],
    };
    await postIssue(agent, body);

    const duplicate = await postIssue(agent, body);
    const confirmed = await postIssue(agent, {
      ...body,
      confirmDuplicate: true,
    });

    expect(duplicate.body.error.code).toBe('DUPLICATE_DOCUMENT');
    expect(confirmed.status).toBe(409);
    expect(confirmed.body.error.code).toBe('INSUFFICIENT_STOCK');
  });
});
