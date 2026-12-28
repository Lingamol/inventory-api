import { randomUUID } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { products } from '../db/schema.ts';
import {
  addProduct,
  getStockBySku,
  postReceipt,
  RECEIPT,
} from '../testing/inventory.ts';
import {
  type Agent,
  createTestApi,
  type TestApi,
} from '../testing/test-api.ts';

describe('input of POST /receipts', () => {
  let api: TestApi;
  let agent: Agent;
  let tea: number;

  beforeEach(async () => {
    api = createTestApi();
    agent = await api.signIn('taras');
    tea = await addProduct(agent, 'TEA');
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
    api.close();
  });

  function post(changes: object) {
    const lines = [{ productId: tea, quantity: 1 }];
    return postReceipt(agent, { ...RECEIPT, lines, ...changes });
  }

  test.each([
    'supplier_delivery',
    'customer_return',
    'stocktake_surplus',
    'opening_stock',
  ])('accepts the reason "%s" without a note', async (reason) => {
    const response = await post({ reason });

    expect(response.status).toBe(201);
    expect(response.body).toMatchObject({ reason, note: null });
  });

  test('accepts the reason "other" with a note', async () => {
    const response = await post({ reason: 'other', note: ' Found it ' });

    expect(response.status).toBe(201);
    expect(response.body).toMatchObject({ reason: 'other', note: 'Found it' });
  });

  test('stores the document number in upper case without outer spaces', async () => {
    const response = await post({ documentNumber: ' ab-1.x_y/z ' });

    expect(response.status).toBe(201);
    expect(response.body.documentNumber).toBe('AB-1.X_Y/Z');
  });

  test('accepts the longest number and note', async () => {
    const response = await post({
      documentNumber: 'A'.repeat(64),
      note: `  ${'é'.repeat(500)}  `,
    });

    expect(response.status).toBe(201);
    expect(response.body.documentNumber).toHaveLength(64);
    expect(response.body.note).toHaveLength(500);
  });

  test('a note of spaces counts as no note', async () => {
    const response = await post({ note: '  ' });

    expect(response.status).toBe(201);
    expect(response.body.note).toBeNull();
  });

  test('accepts 200 lines', async () => {
    const added = api.db
      .insert(products)
      .values(
        Array.from({ length: 200 }, (_, index) => ({
          sku: `P-${index}`,
          name: 'Many',
          unit: 'pcs' as const,
        })),
      )
      .returning({ productId: products.id })
      .all();
    // Not in the order of ids, so that the order of lines is visible.
    const lines = added
      .reverse()
      .map(({ productId }, index) => ({ productId, quantity: index + 1 }));

    const response = await post({ lines });

    expect(response.status).toBe(201);
    expect(
      response.body.lines.map(
        (line: { product: { id: number }; quantity: number }) => ({
          productId: line.product.id,
          quantity: line.quantity,
        }),
      ),
    ).toEqual(lines);
  });

  test.each([
    ['a missing reason', { reason: undefined }],
    ['an unknown reason', { reason: 'gift' }],
    ['a reason for issues', { reason: 'sale' }],
    ['a reason that is not a string', { reason: ['other'], note: 'x' }],
    ['a missing document number', { documentNumber: undefined }],
    ['a document number that is not a string', { documentNumber: 1 }],
    ['a document number of spaces', { documentNumber: '  ' }],
    ['a too long document number', { documentNumber: 'A'.repeat(65) }],
    ['a forbidden character in the number', { documentNumber: 'INV#1' }],
    // Escaped, because these Cyrillic letters look like Latin ones.
    ['a Cyrillic letter in the number', { documentNumber: '\u0410-1' }],
    ['a missing document date', { documentDate: undefined }],
    ['a document date that is not a string', { documentDate: 20260115 }],
    ['a date in another format', { documentDate: '15.01.2026' }],
    ['a date with a time', { documentDate: '2026-01-15T00:00:00Z' }],
    ['a month that does not exist', { documentDate: '2026-13-01' }],
    ['a day that does not exist', { documentDate: '2026-02-30' }],
    ['29 February of a common year', { documentDate: '2025-02-29' }],
    ['a note that is not a string', { note: null }],
    ['a too long note', { note: 'x'.repeat(501) }],
    ['a note with a Cyrillic letter', { note: 'Te\u0430' }],
    ['the reason "other" without a note', { reason: 'other' }],
    ['the reason "other" with an empty note', { reason: 'other', note: ' ' }],
    ['missing lines', { lines: undefined }],
    ['lines that are not an array', { lines: {} }],
    ['no lines', { lines: [] }],
    [
      'more than 200 lines',
      {
        lines: Array.from({ length: 201 }, (_, index) => ({
          productId: index + 1,
          quantity: 1,
        })),
      },
    ],
    ['a line that is not an object', { lines: [1] }],
    ['a line without a product', { lines: [{ quantity: 1 }] }],
    ['a product id in a string', { lines: [{ productId: '1', quantity: 1 }] }],
    ['a product id of zero', { lines: [{ productId: 0, quantity: 1 }] }],
    ['a fractional product id', { lines: [{ productId: 1.5, quantity: 1 }] }],
    [
      'an unknown field in a line',
      { lines: [{ productId: 1, quantity: 1, price: 5 }] },
    ],
    [
      'the same product twice',
      {
        lines: [
          { productId: 1, quantity: 1 },
          { productId: 1, quantity: 2 },
        ],
      },
    ],
    ['an unknown field', { kind: 'receipt' }],
  ])('refuses %s and records nothing', async (_case, changes) => {
    const response = await post(changes);

    expect(response.status).toBe(400);
    expect(response.body).toEqual({
      error: { code: 'VALIDATION_ERROR', message: expect.any(String) },
    });
    expect(await getStockBySku(agent)).toEqual({ TEA: 0 });
  });

  test('refuses a note with an unpaired surrogate', async () => {
    // Raw JSON, because the escape has no valid UTF-8 form.
    const fields = JSON.stringify({
      ...RECEIPT,
      lines: [{ productId: tea, quantity: 1 }],
    });
    const response = await agent
      .post('/receipts')
      .set('Idempotency-Key', randomUUID())
      .type('json')
      .send(fields.replace('{', '{"note":"a\\ud800b",'));

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
    expect(await getStockBySku(agent)).toEqual({ TEA: 0 });
  });

  test('accepts 29 February of a leap year', async () => {
    expect((await post({ documentDate: '2024-02-29' })).status).toBe(201);
  });

  test.each([
    // The local date is ahead of UTC in the first case and behind in the second.
    ['Pacific/Kiritimati', '2026-03-10T23:00:00Z', '2026-03-11', '2026-03-12'],
    ['America/Los_Angeles', '2026-03-11T02:00:00Z', '2026-03-10', '2026-03-11'],
  ])(
    'accepts today and refuses tomorrow in %s',
    async (timeZone, now, today, tomorrow) => {
      vi.stubEnv('TZ', timeZone);
      vi.useFakeTimers({ toFake: ['Date'], now: new Date(now) });

      expect((await post({ documentDate: tomorrow })).status).toBe(400);
      expect((await post({ documentDate: today })).status).toBe(201);
    },
  );
});
