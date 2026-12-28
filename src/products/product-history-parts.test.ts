import { randomUUID } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { documents, movements } from '../db/schema.ts';
import { addProduct } from '../testing/inventory.ts';
import {
  type Agent,
  createTestApi,
  type TestApi,
} from '../testing/test-api.ts';

describe('GET /products/:id/movements in parts', () => {
  let api: TestApi;
  let agent: Agent;
  let tea: number;

  beforeEach(async () => {
    api = createTestApi();
    agent = await api.signIn('taras');
    tea = await addProduct(agent, 'TEA');
  });

  afterEach(() => {
    api.close();
  });

  /** Adds movements directly, because hundreds of requests would be slow. */
  function addMovements(productId: number, count: number): number[] {
    return api.db.transaction((tx) => {
      const document = tx
        .insert(documents)
        .values({
          kind: 'receipt',
          reason: 'opening_stock',
          idempotencyKey: randomUUID(),
          recordedBy: 1,
          recordedAt: new Date(),
        })
        .returning({ id: documents.id })
        .get();
      return Array.from(
        { length: count },
        () =>
          tx
            .insert(movements)
            .values({ documentId: document.id, productId, quantity: 1000 })
            .returning({ id: movements.id })
            .get().id,
      );
    });
  }

  async function readIds(query: string): Promise<number[]> {
    const response = await agent.get(`/products/${tea}/movements${query}`);
    expect(response.status).toBe(200);
    return response.body.map(({ id }: { id: number }) => id);
  }

  test('returns the 50 newest movements by default and up to 200', async () => {
    const newestFirst = addMovements(tea, 201).reverse();

    expect(await readIds('')).toEqual(newestFirst.slice(0, 50));
    expect(await readIds('?limit=1')).toEqual(newestFirst.slice(0, 1));
    expect(await readIds('?limit=200')).toEqual(newestFirst.slice(0, 200));
  });

  test('following "before" returns every movement exactly once', async () => {
    const flour = await addProduct(agent, 'FLOUR', 'kg');
    const ids = addMovements(tea, 3);
    addMovements(flour, 2);
    ids.push(...addMovements(tea, 2));
    const [first, second, third, fourth, fifth] = ids;

    expect(await readIds('?limit=2')).toEqual([fifth, fourth]);
    expect(await readIds(`?limit=2&before=${fourth}`)).toEqual([third, second]);
    expect(await readIds(`?limit=2&before=${second}`)).toEqual([first]);
    expect(await readIds(`?before=${first}`)).toEqual([]);
  });

  test.each([
    'limit=0',
    'limit=201',
    'limit=-1',
    'limit=1.5',
    'limit=1e2',
    'limit=abc',
    'limit=',
    'limit=1&limit=2',
    'before=0',
    'before=-1',
    'before=1.5',
    'before=abc',
    'before=',
    'before=1&before=2',
    'before=99999999999999999999',
  ])('refuses "%s"', async (query) => {
    const response = await agent.get(`/products/${tea}/movements?${query}`);

    expect(response.status).toBe(400);
    expect(response.body.error).toEqual({
      code: 'VALIDATION_ERROR',
      message: expect.stringContaining(`"${query.match(/^[a-z]+/)?.[0]}"`),
    });
  });
});
