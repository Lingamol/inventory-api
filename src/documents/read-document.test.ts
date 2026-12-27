import request from 'supertest';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import {
  addProduct,
  postReceipt,
  RECEIPT,
  readStock,
} from '../testing/inventory.ts';
import {
  type Agent,
  createTestApi,
  type TestApi,
} from '../testing/test-api.ts';

describe('/documents/:id', () => {
  let api: TestApi;
  let agent: Agent;
  let receipt: object;

  beforeEach(async () => {
    api = createTestApi();
    agent = await api.signIn('taras');
    receipt = {
      ...RECEIPT,
      lines: [
        { productId: await addProduct(agent, 'TEA'), quantity: 2 },
        { productId: await addProduct(agent, 'FLOUR', 'kg'), quantity: 0.5 },
      ],
    };
  });

  afterEach(() => {
    api.close();
  });

  test('returns the document with its own lines to another employee', async () => {
    const { body: document } = await postReceipt(agent, receipt);
    await postReceipt(agent, { ...receipt, documentNumber: 'INV-2' });
    const admin = await api.signIn('olena', 'admin');

    const response = await admin.get(`/documents/${document.id}`);

    expect(response.status).toBe(200);
    expect(response.body).toEqual(document);
    expect(response.body.recordedBy.username).toBe('taras');
  });

  test('an unknown id gives 404', async () => {
    const response = await agent.get('/documents/999');

    expect(response.status).toBe(404);
    expect(response.body.error).toEqual({
      code: 'DOCUMENT_NOT_FOUND',
      message: expect.any(String),
    });
  });

  test.each(['0', '-1', '1.5', 'abc', '01', '99999999999999999999'])(
    'the invalid id "%s" gives 400',
    async (id) => {
      const response = await agent.get(`/documents/${id}`);

      expect(response.status).toBe(400);
      expect(response.body.error).toEqual({
        code: 'VALIDATION_ERROR',
        message: 'Document id must be a positive integer',
      });
    },
  );

  test('a request without a session gets 401 and records nothing', async () => {
    const responses = [
      await request(api.app).get('/documents/1'),
      await postReceipt(request.agent(api.app), receipt),
    ];

    for (const response of responses) {
      expect(response.status).toBe(401);
      expect(response.body.error.code).toBe('UNAUTHENTICATED');
    }
    expect(await readStock(agent)).toEqual({ FLOUR: 0, TEA: 0 });
  });
});
