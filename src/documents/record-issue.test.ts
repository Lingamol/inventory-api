import request from 'supertest';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import {
  addProduct,
  addStock,
  getStockBySku,
  postIssue,
} from '../testing/inventory.ts';
import {
  type Agent,
  createTestApi,
  type TestApi,
} from '../testing/test-api.ts';

describe('POST /issues', () => {
  let api: TestApi;
  let agent: Agent;
  let tea: number;
  let flour: number;

  beforeEach(async () => {
    api = createTestApi();
    agent = await api.signIn('taras');
    tea = await addProduct(agent, 'TEA');
    flour = await addProduct(agent, 'FLOUR', 'kg');
    await addStock(agent, tea, 10);
    await addStock(agent, flour, 2.5);
  });

  afterEach(() => {
    api.close();
  });

  test('records an issue with several products and reduces their stock', async () => {
    const response = await postIssue(agent, {
      reason: 'sale',
      documentNumber: 'till-7',
      documentDate: '2026-01-15',
      note: 'Regular customer',
      lines: [
        { productId: flour, quantity: 1.005 },
        { productId: tea, quantity: 4 },
      ],
    });

    expect(response.status).toBe(201);
    expect(response.body).toEqual({
      id: expect.any(Number),
      kind: 'issue',
      reason: 'sale',
      documentNumber: 'TILL-7',
      documentDate: '2026-01-15',
      note: 'Regular customer',
      recordedBy: { id: expect.any(Number), username: 'taras' },
      recordedAt: expect.stringMatching(/^\d{4}-\d\d-\d\dT[\d:.]+Z$/),
      cancelledBy: null,
      cancelledAt: null,
      lines: [
        {
          movementId: expect.any(Number),
          product: { id: flour, sku: 'FLOUR', name: 'FLOUR', unit: 'kg' },
          quantity: 1.005,
        },
        {
          movementId: expect.any(Number),
          product: { id: tea, sku: 'TEA', name: 'TEA', unit: 'pcs' },
          quantity: 4,
        },
      ],
    });
    expect(await getStockBySku(agent)).toEqual({ FLOUR: 1.495, TEA: 6 });
  });

  test('records an issue without a document number and date', async () => {
    const response = await postIssue(agent, {
      reason: 'damage',
      lines: [{ productId: tea, quantity: 1 }],
    });

    expect(response.status).toBe(201);
    expect(response.body).toMatchObject({
      reason: 'damage',
      documentNumber: null,
      documentDate: null,
      note: null,
    });
    expect(await getStockBySku(agent)).toEqual({ FLOUR: 2.5, TEA: 9 });
  });

  test('GET /documents/:id returns the issue', async () => {
    const lines = [{ productId: tea, quantity: 1 }];
    const issue = await postIssue(agent, { reason: 'sale', lines });

    const response = await agent.get(`/documents/${issue.body.id}`);

    expect(response.status).toBe(200);
    expect(response.body).toEqual(issue.body);
    expect(response.body.kind).toBe('issue');
  });

  test('a request without a session gets 401 and records nothing', async () => {
    const response = await postIssue(request.agent(api.app), {
      reason: 'sale',
      lines: [{ productId: tea, quantity: 1 }],
    });

    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe('UNAUTHENTICATED');
    expect(await getStockBySku(agent)).toEqual({ FLOUR: 2.5, TEA: 10 });
  });
});
