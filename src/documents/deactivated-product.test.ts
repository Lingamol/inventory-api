import { randomUUID } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import {
  addProduct,
  addStock,
  postIssue,
  postReceipt,
  RECEIPT,
  readStock,
} from '../testing/inventory.ts';
import {
  type Agent,
  createTestApi,
  type TestApi,
} from '../testing/test-api.ts';

describe('documents with a deactivated product', () => {
  let api: TestApi;
  let agent: Agent;
  let tea: number;
  let salt: number;

  beforeEach(async () => {
    api = createTestApi();
    agent = await api.signIn('taras');
    tea = await addProduct(agent, 'TEA');
    salt = await addProduct(agent, 'SALT');
    await addStock(agent, tea, 5);
  });

  afterEach(() => {
    api.close();
  });

  async function setActive(id: number, active: boolean) {
    const response = await agent.patch(`/products/${id}`).send({ active });
    expect(response.status).toBe(200);
  }

  /** Leaves the product without stock, but with movements. */
  async function deactivateUsedUp(id: number) {
    await addStock(agent, id, 1);
    await postIssue(agent, {
      reason: 'sale',
      lines: [{ productId: id, quantity: 1 }],
    });
    await setActive(id, false);
  }

  test.each([
    ['receipt', postReceipt, RECEIPT],
    ['issue', postIssue, { reason: 'sale' }],
  ])('refuses a new %s and records no line', async (_kind, post, header) => {
    await deactivateUsedUp(salt);

    const response = await post(agent, {
      ...header,
      lines: [
        { productId: tea, quantity: 1 },
        { productId: salt, quantity: 1 },
      ],
    });

    expect(response.status).toBe(409);
    expect(response.body.error).toEqual({
      code: 'PRODUCT_DEACTIVATED',
      message: expect.stringContaining('"SALT"'),
    });
    expect(response.body.error.message).not.toContain('TEA');
    expect(await readStock(agent)).toEqual({ SALT: 0, TEA: 5 });
  });

  test('records documents again after activation, with the key of a refused one', async () => {
    await deactivateUsedUp(salt);
    const lines = [{ productId: salt, quantity: 1 }];
    const key = randomUUID();
    const refused = await postReceipt(agent, { ...RECEIPT, lines }, key);
    await setActive(salt, true);

    const receipt = await postReceipt(agent, { ...RECEIPT, lines }, key);
    const issue = await postIssue(agent, { reason: 'sale', lines });

    expect([refused.status, receipt.status, issue.status]).toEqual([
      409, 201, 201,
    ]);
  });

  test('an unknown product is reported before a deactivated one', async () => {
    await setActive(salt, false);

    const response = await postIssue(agent, {
      reason: 'sale',
      lines: [
        { productId: salt, quantity: 1 },
        { productId: 999, quantity: 1 },
      ],
    });

    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe('PRODUCT_NOT_FOUND');
  });

  test('a deactivated product is reported before a quantity its unit does not allow', async () => {
    await setActive(salt, false);

    const response = await postIssue(agent, {
      reason: 'sale',
      lines: [
        { productId: tea, quantity: 1.5 },
        { productId: salt, quantity: 1 },
      ],
    });

    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe('PRODUCT_DEACTIVATED');
  });

  test('a repeated request returns the existing document', async () => {
    const lines = [{ productId: tea, quantity: 5 }];
    const key = randomUUID();
    const first = await postIssue(agent, { reason: 'sale', lines }, key);
    await setActive(tea, false);

    const response = await postIssue(agent, { reason: 'sale', lines }, key);

    expect(response.status).toBe(200);
    expect(response.body).toEqual(first.body);
  });

  test.each(['receipt', 'issue'])(
    'refuses to cancel a %s that contains one, until the product is activated',
    async (kind) => {
      const lines = [
        { productId: salt, quantity: 1 },
        { productId: tea, quantity: 1 },
      ];
      const receipt = await postReceipt(agent, { ...RECEIPT, lines });
      const issue = await postIssue(agent, { reason: 'sale', lines });
      const { id } = kind === 'receipt' ? receipt.body : issue.body;
      await setActive(salt, false);
      const { body: before } = await agent.get(`/documents/${id}`);

      const refused = await agent.post(`/documents/${id}/cancellation`);

      // Cancelling the receipt would also make the stock of SALT negative.
      expect(refused.status).toBe(409);
      expect(refused.body.error).toEqual({
        code: 'PRODUCT_DEACTIVATED',
        message: expect.stringContaining('"SALT"'),
      });
      expect(refused.body.error.message).not.toContain('TEA');
      expect((await agent.get(`/documents/${id}`)).body).toEqual(before);
      expect(await readStock(agent)).toEqual({ SALT: 0, TEA: 5 });

      await setActive(salt, true);
      await addStock(agent, salt, 1);
      const accepted = await agent.post(`/documents/${id}/cancellation`);
      expect(accepted.status).toBe(200);
    },
  );

  test('a cancelled document is reported as cancelled before a deactivated product', async () => {
    const { body: receipt } = await postReceipt(agent, {
      ...RECEIPT,
      lines: [{ productId: salt, quantity: 1 }],
    });
    await agent.post(`/documents/${receipt.id}/cancellation`);
    await setActive(salt, false);

    const response = await agent.post(`/documents/${receipt.id}/cancellation`);

    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe('DOCUMENT_ALREADY_CANCELLED');
  });
});
