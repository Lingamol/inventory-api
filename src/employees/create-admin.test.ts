import { scryptSync } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { type DatabaseConnection, openDatabase } from '../db/database.ts';
import { employees } from '../db/schema.ts';
import { migrateDatabase } from '../testing/migrate-database.ts';
import {
  createTempDirectory,
  type TempDirectory,
} from '../testing/temp-directory.ts';
import { createAdmin } from './create-admin.ts';

const PASSWORD = 'correct horse battery';

describe('createAdmin', () => {
  let directory: TempDirectory;
  let connection: DatabaseConnection;

  beforeEach(() => {
    directory = createTempDirectory();
    connection = openDatabase(join(directory.path, 'test.db'));
    migrateDatabase(connection.db);
  });

  afterEach(() => {
    connection.close();
    directory.remove();
  });

  function create(
    username: string,
    password = PASSWORD,
    passwordConfirmation = password,
  ) {
    return createAdmin(connection.db, {
      username,
      password,
      passwordConfirmation,
    });
  }

  function storedEmployees() {
    return connection.db.select().from(employees).all();
  }

  test('creates an active admin with a lower-case username', async () => {
    const admin = await create('Olena.K');

    expect(admin).toEqual({
      id: expect.any(Number),
      username: 'olena.k',
      role: 'admin',
      active: true,
    });
    expect(storedEmployees()).toEqual([expect.objectContaining(admin)]);
  });

  test('can create another admin', async () => {
    await create('olena');
    await create('taras');

    expect(storedEmployees()).toMatchObject([
      { username: 'olena', role: 'admin' },
      { username: 'taras', role: 'admin' },
    ]);
  });

  test.each(['abc', 'a'.repeat(32), 'o.k_2-x'])(
    'accepts username "%s"',
    async (username) => {
      expect(await create(username)).toMatchObject({ username });
    },
  );

  test.each(['', 'ab', 'a'.repeat(33), 'olena k', ' olena', 'олена', 'a@b.c'])(
    'rejects username "%s"',
    async (username) => {
      await expect(create(username)).rejects.toThrow('Username must be');
      expect(storedEmployees()).toEqual([]);
    },
  );

  test.each([12, 128])(
    'accepts a password of %i characters',
    async (length) => {
      expect(await create('olena', 'x'.repeat(length))).toMatchObject({
        username: 'olena',
      });
    },
  );

  test.each([0, 11, 129])(
    'rejects a password of %i characters',
    async (length) => {
      await expect(create('olena', 'x'.repeat(length))).rejects.toThrow(
        'Password must be',
      );
      expect(storedEmployees()).toEqual([]);
    },
  );

  test('rejects differing passwords', async () => {
    await expect(create('olena', PASSWORD, `${PASSWORD}!`)).rejects.toThrow(
      'Passwords do not match',
    );
    expect(storedEmployees()).toEqual([]);
  });

  test('refuses a taken username in any letter case', async () => {
    await create('olena');
    const before = storedEmployees();

    await expect(create('OLENA', 'another long password')).rejects.toThrow(
      'Username "olena" is taken',
    );
    expect(storedEmployees()).toEqual(before);
  });

  test('explains that the database is not migrated', async () => {
    const unmigrated = openDatabase(join(directory.path, 'unmigrated.db'));
    try {
      await expect(
        createAdmin(unmigrated.db, {
          username: 'olena',
          password: PASSWORD,
          passwordConfirmation: PASSWORD,
        }),
      ).rejects.toThrow('npm run db:migrate');
    } finally {
      unmigrated.close();
    }
  });

  test('stores the password only as a salted scrypt hash', async () => {
    await create('olena');
    await create('taras');

    const hashes = storedEmployees().map((employee) => employee.passwordHash);
    expect(new Set(hashes).size).toBe(2);
    for (const hash of hashes) {
      const [algorithm, n, r, p, salt = '', key] = hash.split('$');
      expect([algorithm, n, r, p]).toEqual(['scrypt', '131072', '8', '1']);
      expect(
        scryptSync(PASSWORD, Buffer.from(salt, 'base64'), 32, {
          N: 131072,
          r: 8,
          p: 1,
          maxmem: 2 ** 28,
        }).toString('base64'),
      ).toBe(key);
    }
    // Includes the write-ahead log or journal, if there is one.
    for (const file of readdirSync(directory.path)) {
      const content = readFileSync(join(directory.path, file));
      expect(content.includes(PASSWORD)).toBe(false);
    }
  });
});
