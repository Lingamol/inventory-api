import { scryptSync } from 'node:crypto';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import {
  createTestApi,
  PASSWORD,
  sessionCookie,
  type TestApi,
} from '../testing/test-api.ts';

const MINUTE_MS = 60_000;
const WRONG_PASSWORD = 'not the password';

// A low cost, because these tests log in many times.
const CHEAP_HASH = `scrypt$16$8$1$c2FsdA==$${scryptSync(PASSWORD, 'salt', 32, {
  N: 16,
  r: 8,
  p: 1,
}).toString('base64')}`;

describe('login attempt limit', () => {
  let api: TestApi;

  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    api = createTestApi();
    await api.addEmployee({ username: 'olena', passwordHash: CHEAP_HASH });
  });

  afterEach(() => {
    vi.useRealTimers();
    api.close();
  });

  async function fail(username: string, times: number): Promise<void> {
    for (let i = 0; i < times; i++) {
      expect((await api.login(username, WRONG_PASSWORD)).status).toBe(401);
    }
  }

  test('refuses every attempt after five failures', async () => {
    await fail('olena', 5);

    for (const password of [WRONG_PASSWORD, PASSWORD]) {
      const response = await api.login('olena', password);

      expect(response.status).toBe(429);
      expect(response.get('Retry-After')).toBe('900');
      expect(response.body).toEqual({
        error: {
          code: 'TOO_MANY_ATTEMPTS',
          message: 'Too many failed login attempts, try again later',
        },
      });
    }
  });

  test('allows login again 15 minutes after the fifth failure', async () => {
    const start = Date.now();
    await fail('olena', 4);
    vi.setSystemTime(start + 10 * MINUTE_MS);
    await fail('olena', 1);

    // The first four failures are too old by now, but the lock remains.
    vi.setSystemTime(start + 25 * MINUTE_MS - 1);
    const locked = await api.login('olena');
    expect(locked.status).toBe(429);
    expect(locked.get('Retry-After')).toBe('1');

    vi.setSystemTime(start + 25 * MINUTE_MS);
    expect((await api.login('olena')).status).toBe(200);
  });

  test('does not count failures older than 15 minutes', async () => {
    const start = Date.now();
    await fail('olena', 1);
    vi.setSystemTime(start + 10 * MINUTE_MS);
    await fail('olena', 3);

    vi.setSystemTime(start + 15 * MINUTE_MS);
    await fail('olena', 2);

    expect((await api.login('olena')).status).toBe(429);
  });

  test('a successful login clears the count', async () => {
    await fail('olena', 4);
    expect((await api.login('olena')).status).toBe(200);

    await fail('olena', 5);
    expect((await api.login('olena')).status).toBe(429);
  });

  test('counts per username in any letter case', async () => {
    await api.addEmployee({ username: 'taras', passwordHash: CHEAP_HASH });
    await fail('olena', 3);
    await fail('OLENA', 2);

    expect((await api.login('Olena')).status).toBe(429);
    expect((await api.login('taras')).status).toBe(200);
  });

  test('limits a username that does not exist in the same way', async () => {
    await fail('olena', 5);
    await fail('nobody', 5);

    const existing = await api.login('olena');
    const unknown = await api.login('nobody');

    expect(unknown.status).toBe(429);
    expect(unknown.body).toEqual(existing.body);
    expect(unknown.get('Retry-After')).toBe(existing.get('Retry-After'));
  }, 30_000);

  test('checks at most five wrong passwords sent in parallel', async () => {
    // The default hash is slow, so the requests overlap.
    await api.addEmployee({ username: 'taras' });

    const responses = await Promise.all(
      Array.from({ length: 12 }, () => api.login('taras', WRONG_PASSWORD)),
    );

    const statuses = responses.map((response) => response.status);
    expect(statuses.filter((status) => status === 401)).toHaveLength(5);
    expect(statuses.filter((status) => status === 429)).toHaveLength(7);
  }, 30_000);

  test('forgets a username whose failures are too old', async () => {
    const start = Date.now();
    await fail('olena', 5);

    vi.setSystemTime(start + 15 * MINUTE_MS);
    await fail('nobody', 1);

    // Back in time, the username would still be locked if it were remembered.
    vi.setSystemTime(start);
    expect((await api.login('olena')).status).toBe(200);
  });

  test('keeps existing sessions working while the username is locked', async () => {
    const cookie = sessionCookie(await api.login('olena'));
    await fail('olena', 5);
    expect((await api.login('olena')).status).toBe(429);

    const me = await request(api.app).get('/auth/me').set('Cookie', cookie);

    expect(me.status).toBe(200);
  });
});
