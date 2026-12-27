import { existsSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { createApp } from '../app.ts';
import { type DatabaseConnection, openDatabase } from '../db/database.ts';
import {
  createTempDirectory,
  type TempDirectory,
} from '../testing/temp-directory.ts';

describe('GET /health', () => {
  let directory: TempDirectory;
  let connection: DatabaseConnection | undefined;

  beforeEach(() => {
    directory = createTempDirectory();
  });

  afterEach(() => {
    connection?.close();
    connection = undefined;
    directory.remove();
    vi.restoreAllMocks();
  });

  test('returns 200 when the database is readable', async () => {
    const path = join(directory.path, 'missing', 'test.db');
    connection = openDatabase(path);

    const response = await request(
      createApp(connection.db, { cookieSecure: true }),
    ).get('/health');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ status: 'ok' });
    expect(existsSync(path)).toBe(true);
  });

  test('ignores a request body', async () => {
    connection = openDatabase(join(directory.path, 'test.db'));

    const response = await request(
      createApp(connection.db, { cookieSecure: true }),
    )
      .get('/health')
      .type('json')
      .send('{malformed');

    expect(response.status).toBe(200);
  });

  test('returns 503 when the database file is corrupted', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const path = join(directory.path, 'corrupted.db');
    writeFileSync(path, 'not a database '.repeat(100));
    connection = openDatabase(path);

    const response = await request(
      createApp(connection.db, { cookieSecure: true }),
    ).get('/health');

    expect(response.status).toBe(503);
    expect(response.body).toEqual({ status: 'error' });
    expect(log).toHaveBeenCalledOnce();
  });
});
