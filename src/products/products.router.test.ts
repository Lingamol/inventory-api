import request from 'supertest';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { products } from '../db/schema.ts';
import {
  createTestApi,
  sessionCookie,
  type TestApi,
} from '../testing/test-api.ts';

const VALID = { sku: 'TEA-1', name: 'Green tea', unit: 'pcs' };

describe('/products', () => {
  let api: TestApi;
  let storekeeperCookie: string;

  beforeEach(async () => {
    api = createTestApi();
    await api.addEmployee({ username: 'taras' });
    storekeeperCookie = sessionCookie(await api.login('taras'));
  });

  afterEach(() => {
    api.close();
  });

  function create(body: object, cookie = storekeeperCookie) {
    return request(api.app).post('/products').set('Cookie', cookie).send(body);
  }

  function list(cookie = storekeeperCookie) {
    return request(api.app).get('/products').set('Cookie', cookie);
  }

  describe('POST /products', () => {
    test('creates an active product', async () => {
      const response = await create(VALID);

      expect(response.status).toBe(201);
      expect(response.body).toEqual({
        id: expect.any(Number),
        sku: 'TEA-1',
        name: 'Green tea',
        unit: 'pcs',
        active: true,
        stock: 0,
      });
    });

    test('stores the SKU in upper case', async () => {
      const response = await create({ ...VALID, sku: 'ab-1.x_y/z' });

      expect(response.status).toBe(201);
      expect(response.body.sku).toBe('AB-1.X_Y/Z');
      expect((await list()).body).toEqual([response.body]);
    });

    test('removes spaces at both ends before the length checks', async () => {
      const response = await create({
        ...VALID,
        sku: `  ${'A'.repeat(32)}  `,
        name: `  ${'x'.repeat(200)}  `,
      });

      expect(response.status).toBe(201);
      expect(response.body).toMatchObject({
        sku: 'A'.repeat(32),
        name: 'x'.repeat(200),
      });
    });

    test('accepts an SKU and a name of one character', async () => {
      const response = await create({ ...VALID, sku: '7', name: 'X' });

      expect(response.status).toBe(201);
    });

    test.each(['pcs', 'kg', 'g', 'l', 'ml', 'm'])(
      'accepts the unit "%s"',
      async (unit) => {
        const response = await create({ ...VALID, unit });

        expect(response.status).toBe(201);
        expect(response.body.unit).toBe(unit);
      },
    );

    test.each([
      ['accented letters', 'Crème brûlée, Żubrówka, Straße'],
      ['a combining accent', 'Cre\u0300me'],
      ['digits, punctuation and symbols', 'Bulb 5 µm (№7) – 50% & €3 + ™ 🍵'],
    ])('accepts a name with %s', async (_case, name) => {
      const response = await create({ ...VALID, name });

      expect(response.status).toBe(201);
      expect(response.body.name).toBe(name);
    });

    test('two products may have the same name', async () => {
      await create(VALID);

      const response = await create({ ...VALID, sku: 'TEA-2' });

      expect(response.status).toBe(201);
      expect((await list()).body).toHaveLength(2);
    });

    test.each([true, false])(
      'refuses a taken SKU in any letter case when its product has active %s',
      async (active) => {
        api.db
          .insert(products)
          .values({ ...VALID, unit: 'pcs', active })
          .run();

        const response = await create({
          sku: ' tea-1 ',
          name: 'Black tea',
          unit: 'kg',
        });

        expect(response.status).toBe(409);
        expect(response.body).toEqual({
          error: { code: 'SKU_TAKEN', message: 'SKU "TEA-1" is taken' },
        });
        const { body } = await list();
        expect(body).toHaveLength(1);
        expect(body[0]).toMatchObject({ ...VALID, active });
      },
    );

    test.each([
      ['no fields', {}],
      ['an array', []],
      ['a missing SKU', { ...VALID, sku: undefined }],
      ['a missing name', { ...VALID, name: undefined }],
      ['a missing unit', { ...VALID, unit: undefined }],
      ['an SKU that is not a string', { ...VALID, sku: 123 }],
      ['a name that is not a string', { ...VALID, name: null }],
      ['a unit that is not a string', { ...VALID, unit: ['pcs'] }],
      ['an SKU of spaces', { ...VALID, sku: '  ' }],
      ['a too long SKU', { ...VALID, sku: 'A'.repeat(33) }],
      ['an SKU with a space inside', { ...VALID, sku: 'TEA 1' }],
      ['an SKU with a forbidden character', { ...VALID, sku: 'TEA#1' }],
      ['an SKU with an accented letter', { ...VALID, sku: 'THÉ-1' }],
      // Escaped, because these Cyrillic letters look like Latin ones.
      ['an SKU with a Cyrillic letter', { ...VALID, sku: 'TE\u0410-1' }],
      ['a name of spaces', { ...VALID, name: '  ' }],
      ['a too long name', { ...VALID, name: 'x'.repeat(201) }],
      ['a Cyrillic name', { ...VALID, name: 'Чай' }],
      ['a name with a Cyrillic letter', { ...VALID, name: 'Green te\u0430' }],
      ['a Greek name', { ...VALID, name: 'Τσάι' }],
      ['an unknown unit', { ...VALID, unit: 'box' }],
      ['a unit in capital letters', { ...VALID, unit: 'KG' }],
      ['an unknown field', { ...VALID, active: false }],
    ])('rejects %s and creates nothing', async (_case, body) => {
      const response = await create(body);

      expect(response.status).toBe(400);
      expect(response.body).toEqual({
        error: { code: 'VALIDATION_ERROR', message: expect.any(String) },
      });
      expect((await list()).body).toEqual([]);
    });

    test('rejects a name with an unpaired surrogate', async () => {
      // Raw JSON, because the escape has no valid UTF-8 form.
      const response = await request(api.app)
        .post('/products')
        .set('Cookie', storekeeperCookie)
        .type('json')
        .send('{"sku":"TEA-1","name":"a\\ud800b","unit":"pcs"}');

      expect(response.status).toBe(400);
      expect(response.body.error.code).toBe('VALIDATION_ERROR');
      expect((await list()).body).toEqual([]);
    });

    test('rejects a request without a body', async () => {
      const response = await request(api.app)
        .post('/products')
        .set('Cookie', storekeeperCookie);

      expect(response.status).toBe(400);
      expect(response.body.error.code).toBe('VALIDATION_ERROR');
    });
  });

  describe('GET /products', () => {
    test('returns an empty array when there are no products', async () => {
      const response = await list();

      expect(response.status).toBe(200);
      expect(response.body).toEqual([]);
    });

    test('lists products by name in any letter case, then by id', async () => {
      const names = ['Zucchini', 'tea', 'éclair', 'Fig', 'apple', 'Tea', 'Egg'];
      for (const [index, name] of names.entries()) {
        // SKUs in reverse order, so that they cannot decide the order.
        await create({ ...VALID, sku: `SKU-${9 - index}`, name });
      }

      const response = await list();

      expect(response.status).toBe(200);
      expect(response.body.map(({ name }: { name: string }) => name)).toEqual([
        'apple',
        'éclair',
        'Egg',
        'Fig',
        'tea',
        'Tea',
        'Zucchini',
      ]);
    });

    test('shows every product as it was created, including deactivated ones', async () => {
      const created = await create(VALID);
      api.db
        .insert(products)
        .values({ sku: 'OLD', name: 'Old tea', unit: 'kg', active: false })
        .run();

      expect((await list()).body).toEqual([
        created.body,
        {
          id: expect.any(Number),
          sku: 'OLD',
          name: 'Old tea',
          unit: 'kg',
          active: false,
          stock: 0,
        },
      ]);
    });
  });

  describe('access', () => {
    test('an admin can create and list products', async () => {
      await api.addEmployee({ username: 'olena', role: 'admin' });
      const cookie = sessionCookie(await api.login('olena'));

      expect((await create(VALID, cookie)).status).toBe(201);
      expect((await list(cookie)).status).toBe(200);
    });

    test('a request without a session gets 401 and creates nothing', async () => {
      const responses = [
        await request(api.app).get('/products'),
        await request(api.app).post('/products').send(VALID),
      ];

      for (const response of responses) {
        expect(response.status).toBe(401);
        expect(response.body.error.code).toBe('UNAUTHENTICATED');
      }
      expect((await list()).body).toEqual([]);
    });
  });
});
