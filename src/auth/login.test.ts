import { once } from 'node:events';
import { readdirSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { join } from 'node:path';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { employees } from '../db/schema.ts';
import { createAdmin } from '../employees/create-admin.ts';
import {
  createTestApi,
  PASSWORD,
  sessionCookie,
  type TestApi,
} from '../testing/test-api.ts';

const INVALID_CREDENTIALS = {
  error: {
    code: 'INVALID_CREDENTIALS',
    message: 'Wrong username or password',
  },
};

describe('POST /auth/login', () => {
  let api: TestApi;

  beforeEach(() => {
    api = createTestApi();
  });

  afterEach(() => {
    api.close();
  });

  test('logs in an admin created from the command line', async () => {
    const admin = await createAdmin(api.db, {
      username: 'olena',
      password: PASSWORD,
      passwordConfirmation: PASSWORD,
    });

    const response = await api.login('olena');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      id: admin.id,
      username: 'olena',
      role: 'admin',
      active: true,
    });
    const me = await request(api.app)
      .get('/auth/me')
      .set('Cookie', sessionCookie(response));
    expect(me.status).toBe(200);
  });

  test('accepts the username in any letter case', async () => {
    await api.addEmployee({ username: 'olena.k' });

    const response = await api.login('Olena.K');

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({
      username: 'olena.k',
      role: 'storekeeper',
    });
  });

  test('answers every failed login identically and hashes each time', async () => {
    await api.addEmployee({ username: 'olena' });
    await api.addEmployee({ username: 'taras', active: false });

    async function attempt(username: string, password: string) {
      const start = performance.now();
      const response = await api.login(username, password);
      const { date, ...headers } = response.headers;
      return {
        duration: performance.now() - start,
        response: { status: response.status, headers, body: response.body },
      };
    }
    const wrongPassword = await attempt('olena', 'not the password');
    const others = [
      await attempt('nobody', PASSWORD),
      await attempt('not a username!', PASSWORD),
      await attempt('taras', PASSWORD),
      await attempt('taras', 'not the password'),
    ];

    expect(wrongPassword.response).toMatchObject({
      status: 401,
      body: INVALID_CREDENTIALS,
    });
    expect(wrongPassword.response.headers).not.toHaveProperty('set-cookie');
    for (const { response, duration } of others) {
      expect(response).toEqual(wrongPassword.response);
      // Without a hash, a response takes a few milliseconds instead of hundreds.
      expect(duration).toBeGreaterThan(wrongPassword.duration / 5);
    }
  });

  test.each([
    ['deactivated', { active: false }],
    ['given another password', { passwordHash: 'scrypt$2$8$1$AAAA$AAAA' }],
  ])(
    'fails when the employee is %s while the password is verified',
    async (_change, values) => {
      await api.addEmployee({ username: 'olena' });
      const server = createServer(api.app).listen(0);
      await once(server, 'listening');
      let changed = false;
      server.prependListener('request', (req) => {
        // The body is complete, so verification has started by the next turn.
        req.once('end', () => {
          setImmediate(() => {
            api.db.update(employees).set(values).run();
            changed = true;
          });
        });
      });

      try {
        const response = await request(server)
          .post('/auth/login')
          .send({ username: 'olena', password: PASSWORD });

        expect(changed).toBe(true);
        expect(response.status).toBe(401);
        expect(response.body).toEqual(INVALID_CREDENTIALS);
        expect(response.get('Set-Cookie')).toBeUndefined();
      } finally {
        server.close();
      }
    },
  );

  test.each([
    [
      true,
      ['HttpOnly', 'Max-Age=604800', 'Path=/', 'SameSite=Strict', 'Secure'],
    ],
    [false, ['HttpOnly', 'Max-Age=604800', 'Path=/', 'SameSite=Strict']],
  ])(
    'sets the cookie attributes with cookieSecure %s',
    async (cookieSecure, expected) => {
      const other = createTestApi({ cookieSecure });
      try {
        await other.addEmployee({ username: 'olena' });

        const cookies = (await other.login('olena')).get('Set-Cookie') ?? [];

        expect(cookies).toHaveLength(1);
        const [pair, ...attributes] = (cookies[0] ?? '').split('; ');
        // 32 random bytes in base64url.
        expect(pair).toMatch(/^session=[\w-]{43}$/);
        expect(
          attributes.filter((name) => !name.startsWith('Expires=')).sort(),
        ).toEqual(expected);
      } finally {
        other.close();
      }
    },
  );

  test('does not store the raw token', async () => {
    await api.addEmployee({ username: 'olena' });

    const token = sessionCookie(await api.login('olena')).slice(
      'session='.length,
    );

    for (const file of readdirSync(api.directory)) {
      const content = readFileSync(join(api.directory, file));
      expect(content.includes(token)).toBe(false);
      expect(content.includes(Buffer.from(token, 'base64url'))).toBe(false);
    }
  });

  test.each([
    ['no fields', {}],
    ['an array', []],
    ['a missing password', { username: 'olena' }],
    ['a missing username', { password: PASSWORD }],
    ['an empty username', { username: '', password: PASSWORD }],
    ['an empty password', { username: 'olena', password: '' }],
    ['a username that is not a string', { username: 1, password: PASSWORD }],
    ['a password that is not a string', { username: 'olena', password: null }],
    ['a too long username', { username: 'a'.repeat(33), password: PASSWORD }],
    ['a too long password', { username: 'olena', password: 'x'.repeat(129) }],
    [
      'an unknown field',
      { username: 'olena', password: PASSWORD, remember: true },
    ],
  ])('rejects %s', async (_case, body) => {
    const response = await request(api.app).post('/auth/login').send(body);

    expect(response.status).toBe(400);
    expect(response.body).toEqual({
      error: { code: 'VALIDATION_ERROR', message: expect.any(String) },
    });
  });

  test('rejects a request without a body', async () => {
    const response = await request(api.app).post('/auth/login');

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
  });

  test.each([
    ['malformed JSON', 'application/json', '{"password":"secret-value'],
    ['an unsupported charset', 'application/json; charset=latin1', '{}'],
  ])('rejects %s without repeating it', async (_case, type, body) => {
    const response = await request(api.app)
      .post('/auth/login')
      .set('Content-Type', type)
      .send(body);

    expect(response.status).toBe(400);
    expect(response.body).toEqual({
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Request body must be valid JSON',
      },
    });
  });

  test('rejects a body that cannot be decompressed', async () => {
    const response = await request(api.app)
      .post('/auth/login')
      .set('Content-Type', 'application/json')
      .set('Content-Encoding', 'gzip')
      .send('{"not":"gzip"}');

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
  });

  test('rejects an oversized body', async () => {
    const response = await request(api.app)
      .post('/auth/login')
      .send({ username: 'olena', password: 'x'.repeat(200_000) });

    expect(response.status).toBe(413);
    expect(response.body).toEqual({
      error: {
        code: 'PAYLOAD_TOO_LARGE',
        message: 'Request body is too large',
      },
    });
  });
});
