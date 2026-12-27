import { once } from 'node:events';
import {
  createServer,
  request as httpRequest,
  type IncomingMessage,
} from 'node:http';
import type { AddressInfo } from 'node:net';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { employees, sessions } from '../db/schema.ts';
import { interfereWhileHashing } from '../testing/interfere-while-hashing.ts';
import {
  createTestApi,
  sessionCookie,
  type TestApi,
} from '../testing/test-api.ts';

const NEW_PASSWORD = 'initial password';
const VALID = {
  username: 'taras',
  password: NEW_PASSWORD,
  role: 'storekeeper',
};

describe('/employees', () => {
  let api: TestApi;
  let adminCookie: string;

  beforeEach(async () => {
    api = createTestApi();
    await api.addEmployee({ username: 'olena', role: 'admin' });
    adminCookie = sessionCookie(await api.login('olena'));
  });

  afterEach(() => {
    api.close();
  });

  function create(body: object, cookie = adminCookie) {
    return request(api.app).post('/employees').set('Cookie', cookie).send(body);
  }

  function update(id: number | string, body: object, cookie = adminCookie) {
    return request(api.app)
      .patch(`/employees/${id}`)
      .set('Cookie', cookie)
      .send(body);
  }

  function me(cookie: string) {
    return request(api.app).get('/auth/me').set('Cookie', cookie);
  }

  function list(cookie = adminCookie) {
    return request(api.app).get('/employees').set('Cookie', cookie);
  }

  describe('POST /employees', () => {
    test.each(['admin', 'storekeeper'])(
      'creates an active %s who can log in right away',
      async (role) => {
        const response = await create({
          username: 'Taras.K',
          password: NEW_PASSWORD,
          role,
        });

        expect(response.status).toBe(201);
        expect(response.body).toEqual({
          id: expect.any(Number),
          username: 'taras.k',
          role,
          active: true,
        });
        const login = await api.login('taras.k', NEW_PASSWORD);
        expect(login.status).toBe(200);
        const me = await request(api.app)
          .get('/auth/me')
          .set('Cookie', sessionCookie(login));
        expect(me.body).toEqual(response.body);
      },
    );

    test.each([
      ['no fields', {}],
      ['an array', []],
      ['a missing username', { ...VALID, username: undefined }],
      ['a missing password', { ...VALID, password: undefined }],
      ['a missing role', { ...VALID, role: undefined }],
      ['a username that is not a string', { ...VALID, username: 123 }],
      ['a password that is not a string', { ...VALID, password: 123456789012 }],
      ['an unknown role', { ...VALID, role: 'manager' }],
      ['a role in capital letters', { ...VALID, role: 'ADMIN' }],
      ['a role that is not a string', { ...VALID, role: ['admin'] }],
      ['a too short username', { ...VALID, username: 'ab' }],
      ['a too long username', { ...VALID, username: 'a'.repeat(33) }],
      ['a username with a space', { ...VALID, username: 'taras k' }],
      ['a too short password', { ...VALID, password: 'x'.repeat(11) }],
      ['a too long password', { ...VALID, password: 'x'.repeat(129) }],
      ['an unknown field', { ...VALID, active: false }],
    ])('rejects %s', async (_case, body) => {
      const response = await create(body);

      expect(response.status).toBe(400);
      expect(response.body).toEqual({
        error: { code: 'VALIDATION_ERROR', message: expect.any(String) },
      });
    });

    test('rejects a request without a body', async () => {
      const response = await request(api.app)
        .post('/employees')
        .set('Cookie', adminCookie);

      expect(response.status).toBe(400);
      expect(response.body.error.code).toBe('VALIDATION_ERROR');
    });

    test.each([true, false])(
      'refuses a taken username in any letter case when its owner has active %s',
      async (active) => {
        await api.addEmployee({ username: 'taras', active });

        const response = await create({
          username: 'TARAS',
          password: NEW_PASSWORD,
          role: 'admin',
        });

        expect(response.status).toBe(409);
        expect(response.body).toEqual({
          error: {
            code: 'USERNAME_TAKEN',
            message: 'Username "taras" is taken',
          },
        });
      },
    );

    describe.each([
      [
        'is demoted',
        () => {
          api.db.update(employees).set({ role: 'storekeeper' }).run();
        },
        403,
        'FORBIDDEN',
      ],
      [
        'is deactivated',
        () => {
          api.db.update(employees).set({ active: false }).run();
        },
        401,
        'UNAUTHENTICATED',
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
      'when the calling admin %s meanwhile',
      (_case, interfere, status, code) => {
        function createMeanwhile() {
          return interfereWhileHashing(api.app, interfere, (server) =>
            request(server)
              .post('/employees')
              .set('Cookie', adminCookie)
              .send(VALID),
          );
        }

        test('creates nothing', async () => {
          const response = await createMeanwhile();

          expect(response.status).toBe(status);
          expect(response.body.error.code).toBe(code);
          expect((await api.login('taras', NEW_PASSWORD)).status).toBe(401);
        });

        test('does not reveal that the username is taken', async () => {
          await api.addEmployee({ username: 'taras' });

          const response = await createMeanwhile();

          expect(response.status).toBe(status);
          expect(response.body.error.code).toBe(code);
        });
      },
    );
  });

  describe('GET /employees', () => {
    test('lists all employees ordered by username', async () => {
      await api.addEmployee({ username: 'taras', active: false });
      await api.addEmployee({ username: 'andrii' });

      const response = await request(api.app)
        .get('/employees')
        .set('Cookie', adminCookie);

      expect(response.status).toBe(200);
      expect(response.body).toEqual([
        {
          id: expect.any(Number),
          username: 'andrii',
          role: 'storekeeper',
          active: true,
        },
        {
          id: expect.any(Number),
          username: 'olena',
          role: 'admin',
          active: true,
        },
        {
          id: expect.any(Number),
          username: 'taras',
          role: 'storekeeper',
          active: false,
        },
      ]);
    });
  });

  describe('PATCH /employees/:id', () => {
    let tarasId: number;
    let tarasCookie: string;

    beforeEach(async () => {
      await api.addEmployee({ username: 'taras' });
      const login = await api.login('taras');
      tarasId = login.body.id;
      tarasCookie = sessionCookie(login);
    });

    test('changes the role for the next request of an existing session', async () => {
      const response = await update(tarasId, { role: 'admin' });

      expect(response.status).toBe(200);
      expect(response.body).toEqual({
        id: tarasId,
        username: 'taras',
        role: 'admin',
        active: true,
      });
      expect((await list(tarasCookie)).status).toBe(200);

      await update(tarasId, { role: 'storekeeper' });

      expect((await list(tarasCookie)).status).toBe(403);
    });

    test('deactivation ends all sessions and refuses login like a wrong password', async () => {
      const otherClient = sessionCookie(await api.login('taras'));

      const response = await update(tarasId, { active: false });

      expect(response.status).toBe(200);
      expect(response.body).toEqual({
        id: tarasId,
        username: 'taras',
        role: 'storekeeper',
        active: false,
      });
      expect((await me(tarasCookie)).status).toBe(401);
      expect((await me(otherClient)).status).toBe(401);
      expect((await me(adminCookie)).status).toBe(200);
      const login = await api.login('taras');
      const wrongPassword = await api.login('olena', 'not the password');
      expect(login.status).toBe(401);
      expect(login.body.error.code).toBe('INVALID_CREDENTIALS');
      expect(login.body).toEqual(wrongPassword.body);
    });

    test('a deactivated employee stays listed and keeps their username', async () => {
      await update(tarasId, { active: false });

      expect((await list()).body).toContainEqual({
        id: tarasId,
        username: 'taras',
        role: 'storekeeper',
        active: false,
      });
      const response = await create(VALID);
      expect(response.status).toBe(409);
      expect(response.body.error.code).toBe('USERNAME_TAKEN');
    });

    test('a reactivated employee logs in again, but old sessions stay ended', async () => {
      await update(tarasId, { active: false });

      const response = await update(tarasId, { active: true });

      expect(response.status).toBe(200);
      expect(response.body.active).toBe(true);
      expect((await me(tarasCookie)).status).toBe(401);
      expect((await api.login('taras')).status).toBe(200);
    });

    test('a login that races with deactivation leaves no valid session', async () => {
      const [login, response] = await Promise.all([
        api.login('taras'),
        update(tarasId, { active: false }),
      ]);

      expect(response.status).toBe(200);
      expect(login.status).toBe(401);
      expect(login.get('Set-Cookie')).toBeUndefined();
    });

    test('changes the role and deactivates in one request', async () => {
      const response = await update(tarasId, { role: 'admin', active: false });

      expect(response.status).toBe(200);
      expect(response.body).toMatchObject({ role: 'admin', active: false });
      expect((await me(tarasCookie)).status).toBe(401);
    });

    test.each([
      ['demote', { role: 'storekeeper' }],
      ['deactivate', { active: false }],
      ['demote and deactivate', { role: 'storekeeper', active: false }],
    ])('refuses to %s the last active admin', async (_case, changes) => {
      // Neither a storekeeper nor a deactivated admin counts.
      await api.addEmployee({ username: 'ivan', role: 'admin', active: false });
      const before = await me(adminCookie);

      const response = await update(before.body.id, changes);

      expect(response.status).toBe(409);
      expect(response.body).toEqual({
        error: { code: 'LAST_ADMIN', message: expect.any(String) },
      });
      const after = await me(adminCookie);
      expect(after.status).toBe(200);
      expect(after.body).toEqual(before.body);
    });

    test('an admin can demote themselves while another active admin exists', async () => {
      await update(tarasId, { role: 'admin' });

      const response = await update(
        tarasId,
        { role: 'storekeeper' },
        tarasCookie,
      );

      expect(response.status).toBe(200);
      expect((await list(tarasCookie)).status).toBe(403);
    });

    test('an admin can deactivate themselves while another active admin exists', async () => {
      await update(tarasId, { role: 'admin' });

      const response = await update(tarasId, { active: false }, tarasCookie);

      expect(response.status).toBe(200);
      expect((await me(tarasCookie)).status).toBe(401);
    });

    test.each([
      ['deactivated', { active: false }, { active: true }, 401],
      ['demoted', { role: 'storekeeper' }, { role: 'admin' }, 403],
    ])(
      'an admin %s while sending a request cannot undo it',
      async (_change, changes, undo, status) => {
        await update(tarasId, { role: 'admin' });
        const server = createServer(api.app).listen(0);
        await once(server, 'listening');
        try {
          const { port } = server.address() as AddressInfo;
          const body = JSON.stringify(undo);
          const pending = httpRequest({
            port,
            method: 'PATCH',
            path: `/employees/${tarasId}`,
            headers: {
              Cookie: tarasCookie,
              'Content-Type': 'application/json',
              'Content-Length': body.length,
            },
          });
          // The session is checked now, but the body is not complete yet.
          const received = once(server, 'request');
          pending.write(body.slice(0, 1));
          await received;

          expect((await update(tarasId, changes)).status).toBe(200);
          const responded = once(pending, 'response');
          pending.end(body.slice(1));
          const [response] = (await responded) as [IncomingMessage];
          response.resume();

          expect(response.statusCode).toBe(status);
          expect((await list()).body).toContainEqual(
            expect.objectContaining({ id: tarasId, ...changes }),
          );
        } finally {
          server.close();
        }
      },
    );

    test('answers 404 for an unknown id', async () => {
      const response = await update(999, { active: false });

      expect(response.status).toBe(404);
      expect(response.body).toEqual({
        error: { code: 'EMPLOYEE_NOT_FOUND', message: expect.any(String) },
      });
    });

    test.each([
      '0',
      '-1',
      '1.5',
      '1e0',
      '0x1',
      '01',
      'taras',
      '%20',
      '%zz',
      '9007199254740993',
    ])('rejects the id "%s"', async (id) => {
      const response = await update(id, { active: true });

      expect(response.status).toBe(400);
      expect(response.body).toEqual({
        error: { code: 'VALIDATION_ERROR', message: expect.any(String) },
      });
    });

    test.each([
      ['no fields', {}],
      ['an array', []],
      ['an unknown role', { role: 'manager' }],
      ['a null role', { role: null }],
      ['a null active flag', { active: null }],
      ['an active flag that is a string', { active: 'false' }],
      ['an active flag that is a number', { active: 0 }],
      ['an unknown field', { username: 'ivan' }],
      ['an unknown field next to a valid one', { active: false, id: 5 }],
      ['an invalid field next to a valid one', { active: false, role: 'x' }],
    ])('rejects %s and changes nothing', async (_case, body) => {
      const response = await update(tarasId, body);

      expect(response.status).toBe(400);
      expect(response.body).toEqual({
        error: { code: 'VALIDATION_ERROR', message: expect.any(String) },
      });
      expect((await me(tarasCookie)).body.role).toBe('storekeeper');
    });

    test('rejects a request without a body', async () => {
      const response = await request(api.app)
        .patch(`/employees/${tarasId}`)
        .set('Cookie', adminCookie);

      expect(response.status).toBe(400);
      expect(response.body.error.code).toBe('VALIDATION_ERROR');
    });

    test('a storekeeper gets 403 and changes nothing', async () => {
      const response = await update(tarasId, { role: 'admin' }, tarasCookie);

      expect(response.status).toBe(403);
      expect(response.body.error.code).toBe('FORBIDDEN');
      expect((await me(tarasCookie)).body.role).toBe('storekeeper');
    });

    test('a request without a session gets 401', async () => {
      const response = await request(api.app)
        .patch(`/employees/${tarasId}`)
        .send({ active: false });

      expect(response.status).toBe(401);
      expect(response.body.error.code).toBe('UNAUTHENTICATED');
    });
  });

  describe('access', () => {
    test.each(['get', 'post'] as const)(
      'a storekeeper gets 403 on %s',
      async (method) => {
        await api.addEmployee({ username: 'taras' });
        const cookie = sessionCookie(await api.login('taras'));

        const response = await request(api.app)
          [method]('/employees')
          .set('Cookie', cookie)
          .send(method === 'post' ? { ...VALID, username: 'ivan' } : undefined);

        expect(response.status).toBe(403);
        expect(response.body).toEqual({
          error: { code: 'FORBIDDEN', message: 'Admin role required' },
        });
        // Nothing was created.
        expect((await api.login('ivan', NEW_PASSWORD)).status).toBe(401);
      },
    );

    test.each(['get', 'post'] as const)(
      'a request without a session gets 401 on %s',
      async (method) => {
        const response = await request(api.app)[method]('/employees');

        expect(response.status).toBe(401);
        expect(response.body.error.code).toBe('UNAUTHENTICATED');
      },
    );
  });
});
