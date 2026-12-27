import request from 'supertest';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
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
