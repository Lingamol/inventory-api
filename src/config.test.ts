import { resolve } from 'node:path';
import { describe, expect, test } from 'vitest';
import { loadConfig } from './config.ts';

describe('loadConfig', () => {
  test('uses defaults when variables are not set', () => {
    expect(loadConfig({})).toEqual({
      port: 3000,
      databasePath: resolve('data/inventory.db'),
      cookieSecure: true,
    });
  });

  test('reads values from the environment', () => {
    expect(
      loadConfig({
        PORT: '8080',
        DATABASE_PATH: 'other/shop.db',
        COOKIE_SECURE: 'false',
      }),
    ).toEqual({
      port: 8080,
      databasePath: resolve('other/shop.db'),
      cookieSecure: false,
    });
  });

  test.each(['', 'abc', '0', '-1', '3000.5', '65536'])(
    'rejects PORT "%s"',
    (port) => {
      expect(() => loadConfig({ PORT: port })).toThrow('PORT must be');
    },
  );

  test('rejects an empty DATABASE_PATH', () => {
    expect(() => loadConfig({ DATABASE_PATH: '' })).toThrow(
      'DATABASE_PATH must not be empty',
    );
  });

  test('accepts COOKIE_SECURE "true"', () => {
    expect(loadConfig({ COOKIE_SECURE: 'true' }).cookieSecure).toBe(true);
  });

  test.each(['', 'TRUE', '1', 'no', ' false'])(
    'rejects COOKIE_SECURE "%s"',
    (value) => {
      expect(() => loadConfig({ COOKIE_SECURE: value })).toThrow(
        'COOKIE_SECURE must be',
      );
    },
  );
});
