import { once } from 'node:events';
import { createServer } from 'node:http';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { employees, sessions } from '../db/schema.ts';
import { hashPassword } from '../employees/password.ts';
import {
  CHEAP_HASH,
  createTestApi,
  PASSWORD,
  sessionCookie,
  type TestApi,
} from '../testing/test-api.ts';

const NEW_PASSWORD = 'a brand new passphrase';
const VALID = { currentPassword: PASSWORD, newPassword: NEW_PASSWORD };
const LONG = 'x'.repeat(129);

describe('PUT /auth/password', () => {
  let api: TestApi;
  let cookie: string;

  beforeEach(async () => {
    api = createTestApi();
    await api.addEmployee({ username: 'olena', passwordHash: CHEAP_HASH });
    cookie = sessionCookie(await api.login('olena'));
  });

  afterEach(() => {
    api.close();
  });

  function send(body: object, session = cookie) {
    return request(api.app)
      .put('/auth/password')
      .set('Cookie', session)
      .send(body);
  }

  function me(session: string) {
    return request(api.app).get('/auth/me').set('Cookie', session);
  }

  function change(
    currentPassword = PASSWORD,
    newPassword = NEW_PASSWORD,
    session = cookie,
  ) {
    return send({ currentPassword, newPassword }, session);
  }

  test('replaces the password', async () => {
    const response = await change();

    expect(response.status).toBe(204);
    expect((await api.login('olena', NEW_PASSWORD)).status).toBe(200);
    expect((await api.login('olena', PASSWORD)).status).toBe(401);
  });

  test('keeps the current session and ends the other ones of the employee', async () => {
    await api.addEmployee({ username: 'taras', passwordHash: CHEAP_HASH });
    const otherClient = sessionCookie(await api.login('olena'));
    const otherEmployee = sessionCookie(await api.login('taras'));

    await change();

    expect((await me(cookie)).status).toBe(200);
    expect((await me(otherClient)).status).toBe(401);
    expect((await me(otherEmployee)).status).toBe(200);
  });

  test('changes nothing when the other sessions cannot be ended', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const otherClient = sessionCookie(await api.login('olena'));
    api.db.run(
      `CREATE TRIGGER keep_sessions BEFORE DELETE ON sessions
       BEGIN SELECT RAISE(ABORT, 'kept'); END`,
    );

    const response = await change();
    log.mockRestore();

    expect(response.status).toBe(500);
    expect((await me(otherClient)).status).toBe(200);
    expect((await api.login('olena', PASSWORD)).status).toBe(200);
  });

  test('rejects a wrong current password and changes nothing', async () => {
    const otherClient = sessionCookie(await api.login('olena'));

    const response = await change('not the password');

    expect(response.status).toBe(401);
    expect(response.body).toEqual({
      error: { code: 'INVALID_CREDENTIALS', message: 'Wrong current password' },
    });
    expect((await me(cookie)).status).toBe(200);
    expect((await me(otherClient)).status).toBe(200);
    expect((await api.login('olena', PASSWORD)).status).toBe(200);
  });

  test('counts wrong current passwords and failed logins towards one limit', async () => {
    for (let i = 0; i < 3; i++) {
      expect((await change('not the password')).status).toBe(401);
    }
    for (let i = 0; i < 2; i++) {
      const login = await api.login('olena', 'not the password');
      expect(login.status).toBe(401);
    }

    const response = await change();

    expect(response.status).toBe(429);
    expect(response.body.error.code).toBe('TOO_MANY_ATTEMPTS');
    expect(Number(response.get('Retry-After'))).toBeGreaterThan(0);
    expect((await api.login('olena')).status).toBe(429);
    expect((await me(cookie)).status).toBe(200);
  });

  test('a successful change clears the count', async () => {
    for (let i = 0; i < 4; i++) {
      await change('not the password');
    }
    expect((await change()).status).toBe(204);

    expect((await change('not the password')).status).toBe(401);
    expect((await api.login('olena', NEW_PASSWORD)).status).toBe(200);
  });

  test.each([
    ['no fields', {}],
    ['an array', []],
    ['a missing current password', { newPassword: NEW_PASSWORD }],
    ['a missing new password', { currentPassword: PASSWORD }],
    ['an empty current password', { ...VALID, currentPassword: '' }],
    ['a too long current password', { ...VALID, currentPassword: LONG }],
    [
      'a current password that is not a string',
      { ...VALID, currentPassword: 1 },
    ],
    [
      'a new password that is not a string',
      { ...VALID, newPassword: 123456789012 },
    ],
    ['a too short new password', { ...VALID, newPassword: 'x'.repeat(11) }],
    ['a too long new password', { ...VALID, newPassword: LONG }],
    ['an unknown field', { ...VALID, username: 'olena' }],
  ])('rejects %s and changes nothing', async (_case, body) => {
    const response = await send(body);

    expect(response.status).toBe(400);
    expect(response.body).toEqual({
      error: { code: 'VALIDATION_ERROR', message: expect.any(String) },
    });
    expect((await api.login('olena', PASSWORD)).status).toBe(200);
  });

  test('an invalid new password does not count as a failed attempt', async () => {
    for (let i = 0; i < 5; i++) {
      expect((await change('not the password', 'short')).status).toBe(400);
    }

    expect((await change()).status).toBe(204);
  });

  test('needs a session', async () => {
    const response = await request(api.app).put('/auth/password').send(VALID);

    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe('UNAUTHENTICATED');
  });

  describe('while other requests are in progress', () => {
    beforeEach(async () => {
      // The default hash is slow, so the requests overlap.
      const passwordHash = await hashPassword(PASSWORD);
      api.db.update(employees).set({ passwordHash }).run();
    });

    test('checks at most five wrong passwords sent in parallel', async () => {
      const responses = await Promise.all(
        Array.from({ length: 8 }, () => change('not the password')),
      );

      const statuses = responses.map((response) => response.status);
      expect(statuses.filter((status) => status === 401)).toHaveLength(5);
      expect(statuses.filter((status) => status === 429)).toHaveLength(3);
    });

    test('a login with the old password that races with the change leaves no valid session', async () => {
      const [response, ...logins] = await Promise.all([
        change(),
        api.login('olena', PASSWORD),
        api.login('olena', PASSWORD),
      ]);

      expect(response.status).toBe(204);
      for (const login of logins) {
        // A login that finished first got a session, which the change then ended.
        if (login.status === 200) {
          expect((await me(sessionCookie(login))).status).toBe(401);
        } else {
          expect(login.status).toBe(401);
        }
      }
    });

    test.each([
      [
        'the employee is deactivated',
        () => {
          api.db.update(employees).set({ active: false }).run();
        },
      ],
      [
        'the session ends',
        () => {
          api.db.delete(sessions).run();
        },
      ],
    ])('changes nothing when %s meanwhile', async (_case, interfere) => {
      const server = createServer(api.app).listen(0);
      await once(server, 'listening');
      let interfered = false;
      server.prependListener('request', (req) => {
        // The body is complete, so verification has started by the next turn.
        req.once('end', () => {
          setImmediate(() => {
            interfere();
            interfered = true;
          });
        });
      });

      try {
        const response = await request(server)
          .put('/auth/password')
          .set('Cookie', cookie)
          .send(VALID);

        expect(interfered).toBe(true);
        expect(response.status).toBe(401);
        expect(response.body.error.code).toBe('UNAUTHENTICATED');
        api.db.update(employees).set({ active: true }).run();
        expect((await api.login('olena', PASSWORD)).status).toBe(200);
      } finally {
        server.close();
      }
    });

    test('only one of two parallel changes in one session succeeds', async () => {
      const passwords = ['first new passphrase', 'second new passphrase'];
      const responses = await Promise.all(
        passwords.map((password) => change(PASSWORD, password)),
      );

      const statuses = responses.map((response) => response.status);
      expect(statuses.toSorted()).toEqual([204, 401]);
      const loser = statuses.indexOf(401);
      expect(responses[loser]?.body.error.code).toBe('INVALID_CREDENTIALS');
      expect((await api.login('olena', passwords[loser])).status).toBe(401);
      expect((await api.login('olena', passwords[1 - loser])).status).toBe(200);
    });
  });
});
