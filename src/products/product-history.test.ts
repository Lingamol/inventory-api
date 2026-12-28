import request from 'supertest';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import {
  addProduct,
  postIssue,
  postReceipt,
  RECEIPT,
} from '../testing/inventory.ts';
import {
  type Agent,
  createTestApi,
  type TestApi,
} from '../testing/test-api.ts';

describe('GET /products/:id/movements', () => {
  let api: TestApi;
  let agent: Agent;
  let tea: number;
  let flour: number;

  beforeEach(async () => {
    api = createTestApi();
    agent = await api.signIn('taras');
    tea = await addProduct(agent, 'TEA');
    flour = await addProduct(agent, 'FLOUR', 'kg');
  });

  afterEach(() => {
    api.close();
  });

  test('shows only the movements of this product, newest first', async () => {
    const { body: receipt } = await postReceipt(agent, {
      ...RECEIPT,
      note: 'Two boxes',
      lines: [
        { productId: tea, quantity: 10 },
        { productId: flour, quantity: 2.5 },
      ],
    });
    await postIssue(agent, {
      reason: 'sale',
      lines: [{ productId: tea, quantity: 1 }],
    });
    const { body: issue } = await postIssue(agent, {
      reason: 'damage',
      lines: [
        { productId: tea, quantity: 3 },
        { productId: flour, quantity: 0.125 },
      ],
    });

    const response = await agent.get(`/products/${flour}/movements`);

    const { lines: receiptLines, ...receiptHeader } = receipt;
    const { lines: issueLines, ...issueHeader } = issue;
    expect(response.status).toBe(200);
    expect(response.body).toEqual([
      {
        id: issueLines[1].movementId,
        quantity: 0.125,
        document: issueHeader,
      },
      {
        id: receiptLines[1].movementId,
        quantity: 2.5,
        document: receiptHeader,
      },
    ]);
    expect(issueHeader).toMatchObject({ kind: 'issue', cancelledBy: null });
  });

  test('a product without movements has an empty history', async () => {
    const response = await agent.get(`/products/${tea}/movements`);

    expect(response.status).toBe(200);
    expect(response.body).toEqual([]);
  });

  test('an unknown id gives 404', async () => {
    const response = await agent.get('/products/999/movements');

    expect(response.status).toBe(404);
    expect(response.body.error).toEqual({
      code: 'PRODUCT_NOT_FOUND',
      message: 'No product with id 999',
    });
  });

  test.each(['0', '-1', '1.5', 'abc', '01', '99999999999999999999'])(
    'the invalid id "%s" gives 400',
    async (id) => {
      const response = await agent.get(`/products/${id}/movements`);

      expect(response.status).toBe(400);
      expect(response.body.error).toEqual({
        code: 'VALIDATION_ERROR',
        message: 'Product id must be a positive integer',
      });
    },
  );

  test('names deactivated employees who recorded and cancelled a document', async () => {
    const admin = await api.signIn('olena', 'admin');
    const colleague = await api.signIn('ivan');
    const { body: recorder } = await agent.get('/auth/me');
    const { body: canceller } = await colleague.get('/auth/me');
    const { body: receipt } = await postReceipt(agent, {
      ...RECEIPT,
      lines: [{ productId: tea, quantity: 10 }],
    });
    const { body: cancelled } = await colleague.post(
      `/documents/${receipt.id}/cancellation`,
    );
    for (const { id } of [recorder, canceller]) {
      const { status } = await admin
        .patch(`/employees/${id}`)
        .send({ active: false });
      expect(status).toBe(200);
    }

    const response = await admin.get(`/products/${tea}/movements`);

    expect(response.status).toBe(200);
    expect(response.body).toHaveLength(1);
    expect(response.body[0]).toMatchObject({
      quantity: 10,
      document: {
        id: receipt.id,
        recordedBy: { id: recorder.id, username: 'taras' },
        cancelledBy: { id: canceller.id, username: 'ivan' },
        cancelledAt: cancelled.cancelledAt,
      },
    });
  });

  test('a request without a session gets 401', async () => {
    const response = await request(api.app).get(`/products/${tea}/movements`);

    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe('UNAUTHENTICATED');
  });
});
