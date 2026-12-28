import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import {
  addProduct,
  addStock,
  postIssue,
  postReceipt,
  RECEIPT,
  readStock,
} from '../testing/inventory.ts';
import {
  type Agent,
  createTestApi,
  type TestApi,
} from '../testing/test-api.ts';

const PAPER = { documentNumber: 'TILL-1', documentDate: '2026-01-15' };

describe('input of POST /issues', () => {
  let api: TestApi;
  let agent: Agent;
  let tea: number;

  beforeEach(async () => {
    api = createTestApi();
    agent = await api.signIn('taras');
    tea = await addProduct(agent, 'TEA');
    await addStock(agent, tea, 5);
  });

  afterEach(() => {
    vi.useRealTimers();
    api.close();
  });

  function post(changes: object) {
    const lines = [{ productId: tea, quantity: 1 }];
    return postIssue(agent, { reason: 'sale', lines, ...changes });
  }

  test.each([
    'sale',
    'damage',
    'expiry',
    'loss',
    'supplier_return',
    'internal_use',
  ])('accepts the reason "%s" without a note', async (reason) => {
    const response = await post({ reason });

    expect(response.status).toBe(201);
    expect(response.body).toMatchObject({ reason, note: null });
  });

  test('accepts the reason "other" with a note', async () => {
    const response = await post({ reason: 'other', note: ' Gift ' });

    expect(response.status).toBe(201);
    expect(response.body).toMatchObject({ reason: 'other', note: 'Gift' });
  });

  test.each([
    ['a missing reason', { reason: undefined }],
    ['the reason "supplier_delivery"', { reason: 'supplier_delivery' }],
    ['the reason "customer_return"', { reason: 'customer_return' }],
    ['the reason "stocktake_surplus"', { reason: 'stocktake_surplus' }],
    ['the reason "opening_stock"', { reason: 'opening_stock' }],
    ['the reason "other" without a note', { reason: 'other' }],
    ['the reason "other" with an empty note', { reason: 'other', note: ' ' }],
    ['a number without a date', { documentNumber: 'TILL-1' }],
    ['a date without a number', { documentDate: '2026-01-15' }],
    ['a number and date of null', { documentNumber: null, documentDate: null }],
    ['an empty number', { ...PAPER, documentNumber: ' ' }],
    ['a forbidden character in the number', { ...PAPER, documentNumber: '#1' }],
    // Escaped, because this Cyrillic letter looks like a Latin one.
    ['a Cyrillic letter in the number', { ...PAPER, documentNumber: '\u0410' }],
    ['a date that does not exist', { ...PAPER, documentDate: '2026-02-30' }],
    ['a note with a Cyrillic letter', { note: 'Te\u0430' }],
    ['a too long note', { note: 'x'.repeat(501) }],
    ['no lines', { lines: [] }],
    ['a quantity of zero', { lines: [{ productId: 1, quantity: 0 }] }],
    [
      'a fractional number of pcs',
      { lines: [{ productId: 1, quantity: 1.5 }] },
    ],
    ['an unknown field', { kind: 'issue' }],
  ])('refuses %s and records nothing', async (_case, changes) => {
    const response = await post(changes);

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
    expect(await readStock(agent)).toEqual({ TEA: 5 });
  });

  test.each([
    'sale',
    'damage',
    'expiry',
    'loss',
    'supplier_return',
    'internal_use',
  ])('a receipt refuses the reason "%s"', async (reason) => {
    const lines = [{ productId: tea, quantity: 1 }];

    const response = await postReceipt(agent, { ...RECEIPT, reason, lines });

    expect(response.status).toBe(400);
    expect(await readStock(agent)).toEqual({ TEA: 5 });
  });

  test('accepts a document date of today and refuses tomorrow', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 2, 10, 12) });

    const tomorrow = await post({ ...PAPER, documentDate: '2026-03-11' });
    const today = await post({ ...PAPER, documentDate: '2026-03-10' });

    expect([tomorrow.status, today.status]).toEqual([400, 201]);
  });
});
