import { once } from 'node:events';
import { createServer } from 'node:http';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { employees, sessions } from '../db/schema.ts';
import {
  CHEAP_HASH,
  createTestApi,
  PASSWORD,
  sessionCookie,
  type TestApi,
} from '../testing/test-api.ts';
import { hashPassword } from './password.ts';

const NEW_PASSWORD = 'a brand new passphrase';

describe('PUT /employees/:id/password', () => {
  let api: TestApi;
  let adminId: number;
  let adminCookie: string;
  let tarasId: number;
  let tarasCookie: string;

  beforeEach(async () => {
    api = createTestApi();
    await api.addEmployee({
      username: 'olena',
      role: 'admin',
      passwordHash: CHEAP_HASH,
    });
    await api.addEmployee({ username: 'taras', passwordHash: CHEAP_HASH });
    const adminLogin = await api.login('olena');
    adminId = adminLogin.body.id;
    adminCookie = sessionCookie(adminLogin);
    const tarasLogin = await api.login('taras');
    tarasId = tarasLogin.body.id;
    tarasCookie = sessionCookie(tarasLogin);
  });

  afterEach(() => {
    api.close();
  });

  function reset(
    id: number | string,
    body: object = { password: NEW_PASSWORD },
    cookie = adminCookie,
  ) {
    return request(api.app)
      .put(`/employees/${id}/password`)
      .set('Cookie', cookie)
      .send(body);
  }

  function me(cookie: string) {
    return request(api.app).get('/auth/me').set('Cookie', cookie);
  }

  test('replaces the password', async () => {
    const response = await reset(tarasId);

    expect(response.status).toBe(204);
    expect((await api.login('taras', NEW_PASSWORD)).status).toBe(200);
    expect((await api.login('taras', PASSWORD)).status).toBe(401);
  });

  test('ends all sessions of the employee and no others', async () => {
    const otherClient = sessionCookie(await api.login('taras'));

    await reset(tarasId);

    expect((await me(tarasCookie)).status).toBe(401);
    expect((await me(otherClient)).status).toBe(401);
    expect((await me(adminCookie)).status).toBe(200);
  });

  test('ends all sessions of admins who reset their own password', async () => {
    const otherClient = sessionCookie(await api.login('olena'));

    const response = await reset(adminId);

    expect(response.status).toBe(204);
    expect((await me(adminCookie)).status).toBe(401);
    expect((await me(otherClient)).status).toBe(401);
    expect((await api.login('olena', NEW_PASSWORD)).status).toBe(200);
  });

  test('changes nothing when the sessions cannot be ended', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    api.db.run(
      `CREATE TRIGGER keep_sessions BEFORE DELETE ON sessions
       BEGIN SELECT RAISE(ABORT, 'kept'); END`,
    );

    const response = await reset(tarasId);
    log.mockRestore();

    expect(response.status).toBe(500);
    expect((await me(tarasCookie)).status).toBe(200);
    expect((await api.login('taras', PASSWORD)).status).toBe(200);
  });

  test('lets a locked employee log in immediately', async () => {
    for (let i = 0; i < 5; i++) {
      await api.login('taras', 'not the password');
    }
    expect((await api.login('taras')).status).toBe(429);

    await reset(tarasId);

    expect((await api.login('taras', NEW_PASSWORD)).status).toBe(200);
  });

  test('answers 404 for an unknown id', async () => {
    const response = await reset(999);

    expect(response.status).toBe(404);
    expect(response.body).toEqual({
      error: { code: 'EMPLOYEE_NOT_FOUND', message: expect.any(String) },
    });
  });

  test.each([
    ['a cheap', () => CHEAP_HASH],
    ['a slow', () => hashPassword(PASSWORD)],
  ])(
    'a racing login with the old password and %s hash leaves no valid session',
    async (_case, oldHash) => {
      const passwordHash = await oldHash();
      api.db.update(employees).set({ passwordHash }).run();

      const [response, ...logins] = await Promise.all([
        reset(tarasId),
        api.login('taras', PASSWORD),
        api.login('taras', PASSWORD),
      ]);

      expect(response.status).toBe(204);
      for (const login of logins) {
        // A login that finished first got a session, which the reset then ended.
        if (login.status === 200) {
          expect((await me(sessionCookie(login))).status).toBe(401);
        } else {
          expect(login.status).toBe(401);
        }
      }
    },
  );

  test('does not activate a deactivated employee', async () => {
    const setActive = (active: boolean) =>
      request(api.app)
        .patch(`/employees/${tarasId}`)
        .set('Cookie', adminCookie)
        .send({ active });
    await setActive(false);

    expect((await reset(tarasId)).status).toBe(204);

    expect((await api.login('taras', NEW_PASSWORD)).status).toBe(401);
    await setActive(true);
    expect((await api.login('taras', NEW_PASSWORD)).status).toBe(200);
  });

  test.each([
    ['no fields', {}],
    ['an array', []],
    ['a password that is not a string', { password: 123456789012 }],
    ['a too short password', { password: 'x'.repeat(11) }],
    ['a too long password', { password: 'x'.repeat(129) }],
    ['an unknown field', { password: NEW_PASSWORD, active: true }],
  ])('rejects %s and changes nothing', async (_case, body) => {
    const response = await reset(tarasId, body);

    expect(response.status).toBe(400);
    expect(response.body).toEqual({
      error: { code: 'VALIDATION_ERROR', message: expect.any(String) },
    });
    expect((await me(tarasCookie)).status).toBe(200);
    expect((await api.login('taras', PASSWORD)).status).toBe(200);
  });

  test.each(['0', '1.5', 'taras', '%zz'])('rejects the id "%s"', async (id) => {
    const response = await reset(id);

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
  });

  test('a storekeeper gets 403 and changes nothing', async () => {
    const response = await reset(adminId, undefined, tarasCookie);

    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe('FORBIDDEN');
    expect((await me(adminCookie)).status).toBe(200);
    expect((await api.login('olena', PASSWORD)).status).toBe(200);
  });

  test('a request without a session gets 401', async () => {
    const response = await request(api.app)
      .put(`/employees/${tarasId}/password`)
      .send({ password: NEW_PASSWORD });

    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe('UNAUTHENTICATED');
  });

  test.each([
    [
      'is demoted',
      () => {
        api.db.update(employees).set({ role: 'storekeeper' }).run();
      },
      403,
      'FORBIDDEN',
    ],
    [
      'loses their session',
      () => {
        api.db.delete(sessions).run();
      },
      401,
      'UNAUTHENTICATED',
    ],
  ])(
    'changes nothing when the calling admin %s meanwhile',
    async (_case, interfere, status, code) => {
      const server = createServer(api.app).listen(0);
      await once(server, 'listening');
      let interfered = false;
      server.prependListener('request', (req) => {
        // The body is complete, so hashing has started by the next turn.
        req.once('end', () => {
          setImmediate(() => {
            interfere();
            interfered = true;
          });
        });
      });

      try {
        const response = await request(server)
          .put(`/employees/${tarasId}/password`)
          .set('Cookie', adminCookie)
          .send({ password: NEW_PASSWORD });

        expect(interfered).toBe(true);
        expect(response.status).toBe(status);
        expect(response.body.error.code).toBe(code);
        expect((await api.login('taras', PASSWORD)).status).toBe(200);
      } finally {
        server.close();
      }
    },
  );
});
