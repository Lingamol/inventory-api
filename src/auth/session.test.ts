import request from 'supertest';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { employees } from '../db/schema.ts';
import {
  createTestApi,
  sessionCookie,
  type TestApi,
} from '../testing/test-api.ts';

const SEVEN_DAYS_MS = 604_800_000;

describe('session', () => {
  let api: TestApi;

  beforeEach(async () => {
    api = createTestApi();
    await api.addEmployee({ username: 'olena' });
  });

  afterEach(() => {
    vi.useRealTimers();
    api.close();
  });

  async function logIn(): Promise<string> {
    return sessionCookie(await api.login('olena'));
  }

  function get(path: string, cookie: string) {
    return request(api.app).get(path).set('Cookie', cookie);
  }

  test('GET /auth/me returns the current employee', async () => {
    const cookie = await logIn();

    const response = await get('/auth/me', `theme=dark; ${cookie}; lang=uk`);

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      id: expect.any(Number),
      username: 'olena',
      role: 'storekeeper',
      active: true,
    });
  });

  test('lets a request through to an unknown route and to body parsing', async () => {
    const cookie = await logIn();

    expect((await get('/unknown', cookie)).status).toBe(404);
    const malformed = await request(api.app)
      .post('/unknown')
      .set('Cookie', cookie)
      .type('json')
      .send('{malformed');
    expect(malformed.status).toBe(400);
  });

  test('logout ends only the current session', async () => {
    const cookie = await logIn();
    const otherClient = await logIn();

    const response = await request(api.app)
      .post('/auth/logout')
      .set('Cookie', cookie);

    expect(response.status).toBe(204);
    const [cleared = ''] = response.get('Set-Cookie') ?? [];
    expect(cleared).toMatch(/^session=;/);
    expect(cleared).toContain('Path=/');
    expect(cleared).toContain('Expires=Thu, 01 Jan 1970');
    expect((await get('/auth/me', cookie)).status).toBe(401);
    expect((await get('/auth/me', otherClient)).status).toBe(200);
  });

  test('ends seven days after login, even when used', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    const loginTime = Date.now();
    const cookie = await logIn();

    vi.setSystemTime(loginTime + SEVEN_DAYS_MS - 1);
    expect((await get('/auth/me', cookie)).status).toBe(200);

    vi.setSystemTime(loginTime + SEVEN_DAYS_MS);
    expect((await get('/auth/me', cookie)).status).toBe(401);
  });

  test('login deletes expired sessions and keeps the others', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    const start = Date.now();
    const expired = await logIn();
    vi.setSystemTime(start + SEVEN_DAYS_MS / 2);
    const valid = await logIn();

    vi.setSystemTime(start + SEVEN_DAYS_MS);
    await logIn();

    // Back in time, the first session would work again if it still existed.
    vi.setSystemTime(start + SEVEN_DAYS_MS / 2);
    expect((await get('/auth/me', expired)).status).toBe(401);
    expect((await get('/auth/me', valid)).status).toBe(200);
  });

  test('stops working when the employee is deactivated', async () => {
    const cookie = await logIn();

    api.db.update(employees).set({ active: false }).run();

    expect((await get('/auth/me', cookie)).status).toBe(401);
  });

  test('uses the current role of the employee', async () => {
    const cookie = await logIn();

    api.db.update(employees).set({ role: 'admin' }).run();

    expect((await get('/auth/me', cookie)).body.role).toBe('admin');
  });
});
