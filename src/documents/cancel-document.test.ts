import request from 'supertest';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { addProduct, postReceipt, RECEIPT } from '../testing/inventory.ts';
import {
  type Agent,
  createTestApi,
  type TestApi,
} from '../testing/test-api.ts';

describe('POST /documents/:id/cancellation', () => {
  let api: TestApi;
  let agent: Agent;
  let colleague: Agent;
  let tea: number;

  beforeEach(async () => {
    api = createTestApi();
    agent = await api.signIn('taras');
    colleague = await api.signIn('olena');
    tea = await addProduct(agent, 'TEA');
  });

  afterEach(() => {
    vi.useRealTimers();
    api.close();
  });

  async function recordReceipt() {
    const { body } = await postReceipt(agent, {
      ...RECEIPT,
      lines: [{ productId: tea, quantity: 3 }],
    });
    return body;
  }

  test('a storekeeper cancels a document that a colleague recorded', async () => {
    const document = await recordReceipt();
    const { body: canceller } = await colleague.get('/auth/me');
    const before = Date.now();

    const response = await colleague.post(
      `/documents/${document.id}/cancellation`,
    );

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      ...document,
      cancelledBy: { id: canceller.id, username: 'olena' },
      cancelledAt: expect.stringMatching(/^\d{4}-\d\d-\d\dT[\d:.]+Z$/),
    });
    const cancelledAt = Date.parse(response.body.cancelledAt);
    expect(cancelledAt).toBeGreaterThanOrEqual(before);
    expect(cancelledAt).toBeLessThanOrEqual(Date.now());
    const { body: read } = await agent.get(`/documents/${document.id}`);
    expect(read).toEqual(response.body);
  });

  test('a second cancellation is refused and keeps the first one', async () => {
    const document = await recordReceipt();
    const path = `/documents/${document.id}/cancellation`;
    const first = await colleague.post(path);

    const response = await agent.post(path);

    expect(response.status).toBe(409);
    expect(response.body.error).toEqual({
      code: 'DOCUMENT_ALREADY_CANCELLED',
      message: expect.any(String),
    });
    const { body: read } = await agent.get(`/documents/${document.id}`);
    expect(read).toEqual(first.body);
  });

  test('of two parallel cancellations, exactly one succeeds', async () => {
    const document = await recordReceipt();
    const path = `/documents/${document.id}/cancellation`;

    const responses = await Promise.all([
      agent.post(path),
      colleague.post(path),
    ]);

    expect(responses.map(({ status }) => status).sort()).toEqual([200, 409]);
  });

  test('a document recorded a year ago can be cancelled', async () => {
    const document = await recordReceipt();
    vi.useFakeTimers({
      toFake: ['Date'],
      now: Date.now() + 365 * 24 * 60 * 60 * 1000,
    });
    // The sessions from a year ago have ended.
    const newcomer = await api.signIn('ivan');

    const response = await newcomer.post(
      `/documents/${document.id}/cancellation`,
    );

    expect(response.status).toBe(200);
    expect(response.body.recordedAt).toBe(document.recordedAt);
    expect(response.body.cancelledAt).toBe(new Date().toISOString());
  });

  test('an unknown id gives 404', async () => {
    const response = await agent.post('/documents/999/cancellation');

    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe('DOCUMENT_NOT_FOUND');
  });

  test.each(['0', '1.5', 'abc'])(
    'the invalid id "%s" gives 400',
    async (id) => {
      const response = await agent.post(`/documents/${id}/cancellation`);

      expect(response.status).toBe(400);
      expect(response.body.error.code).toBe('VALIDATION_ERROR');
    },
  );

  test('a request without a session gets 401 and cancels nothing', async () => {
    const document = await recordReceipt();

    const response = await request(api.app).post(
      `/documents/${document.id}/cancellation`,
    );

    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe('UNAUTHENTICATED');
    const { body: read } = await agent.get(`/documents/${document.id}`);
    expect(read).toEqual(document);
  });
});
