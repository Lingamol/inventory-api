import { scryptSync } from 'node:crypto';
import { join } from 'node:path';
import type { Express } from 'express';
import request, { type Response } from 'supertest';
import { type AppOptions, createApp } from '../app.ts';
import { type Database, openDatabase } from '../db/database.ts';
import { employees } from '../db/schema.ts';
import type { Employee } from '../employees/employee.ts';
import { hashPassword } from '../employees/password.ts';
import { migrateDatabase } from './migrate-database.ts';
import { createTempDirectory } from './temp-directory.ts';

/** Sends requests as one logged-in employee. */
export type Agent = ReturnType<typeof request.agent>;

export const PASSWORD = 'correct horse battery';

/** A hash of `PASSWORD` with a low cost, for tests that verify it many times. */
export const CHEAP_HASH = `scrypt$16$8$1$c2FsdA==$${scryptSync(
  PASSWORD,
  'salt',
  32,
  { N: 16, r: 8, p: 1 },
).toString('base64')}`;

// Hashing is slow on purpose, so employees in tests share one hash.
let passwordHash: Promise<string> | undefined;

export interface TestApi {
  app: Express;
  db: Database;
  /** The directory that contains only the database files. */
  directory: string;
  /** Adds an active storekeeper with `PASSWORD`, unless told otherwise. */
  addEmployee: (
    values: Partial<typeof employees.$inferInsert> & { username: string },
  ) => Promise<void>;
  login: (username: string, password?: string) => Promise<Response>;
  /** Adds an employee with a cheap password hash and logs them in. */
  signIn: (username: string, role?: Employee['role']) => Promise<Agent>;
  close: () => void;
}

/** Starts the app on a temporary database that has the real migrations. */
export function createTestApi(
  options: AppOptions = { cookieSecure: true },
): TestApi {
  const directory = createTempDirectory();
  const { db, close } = openDatabase(join(directory.path, 'test.db'));
  migrateDatabase(db);
  const app = createApp(db, options);

  const addEmployee: TestApi['addEmployee'] = async (values) => {
    passwordHash ??= hashPassword(PASSWORD);
    db.insert(employees)
      .values({
        role: 'storekeeper',
        passwordHash: await passwordHash,
        ...values,
      })
      .run();
  };
  const login: TestApi['login'] = async (username, password = PASSWORD) =>
    request(app).post('/auth/login').send({ username, password });

  return {
    app,
    db,
    directory: directory.path,
    addEmployee,
    login,
    signIn: async (username, role = 'storekeeper') => {
      await addEmployee({ username, role, passwordHash: CHEAP_HASH });
      const cookie = sessionCookie(await login(username));
      return request.agent(app).set('Cookie', cookie);
    },
    close: () => {
      close();
      directory.remove();
    },
  };
}

/** The `session=token` pair that a client sends back after login. */
export function sessionCookie(login: Response): string {
  const pair = login.get('Set-Cookie')?.[0]?.split(';')[0];
  if (!pair?.startsWith('session=')) {
    throw new Error(`No session cookie in a ${login.status} response`);
  }
  return pair;
}
