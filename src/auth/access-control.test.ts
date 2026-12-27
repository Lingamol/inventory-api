import request from 'supertest';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { createTestApi, type TestApi } from '../testing/test-api.ts';

const UNAUTHENTICATED = {
  error: { code: 'UNAUTHENTICATED', message: 'Login required' },
};

describe('requests without a session', () => {
  let api: TestApi;

  beforeEach(() => {
    api = createTestApi();
  });

  afterEach(() => {
    api.close();
  });

  test.each([
    ['GET', '/'],
    ['GET', '/unknown'],
    ['DELETE', '/unknown'],
    ['GET', '/auth/me'],
    ['POST', '/auth/logout'],
    ['GET', '/auth/login'],
    ['POST', '/health'],
    ['OPTIONS', '/health'],
    ['GET', '/health/unknown'],
  ])('%s %s returns 401', async (method, path) => {
    const response = await request(api.app)[
      method.toLowerCase() as 'get' | 'post' | 'delete' | 'options'
    ](path);

    expect(response.status).toBe(401);
    expect(response.body).toEqual(UNAUTHENTICATED);
  });

  test.each(['session=', 'session=forged', 'other=1', 'session'])(
    'cookie "%s" is not a session',
    async (cookie) => {
      const response = await request(api.app)
        .get('/unknown')
        .set('Cookie', cookie);

      expect(response.status).toBe(401);
      expect(response.body).toEqual(UNAUTHENTICATED);
    },
  );

  test('are rejected before their body is parsed', async () => {
    const response = await request(api.app)
      .post('/unknown')
      .type('json')
      .send('{malformed');

    expect(response.status).toBe(401);
  });

  test('GET /health still works', async () => {
    const response = await request(api.app).get('/health');

    expect(response.status).toBe(200);
  });
});
