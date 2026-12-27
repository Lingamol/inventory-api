import { Router } from 'express';
import type { Config } from '../config.ts';
import type { Database } from '../db/database.ts';
import { MAX_PASSWORD_LENGTH } from '../employees/password.ts';
import { MAX_USERNAME_LENGTH } from '../employees/username.ts';
import { validationError } from '../errors.ts';
import { parseFields, parseString } from '../json-body.ts';
import { changePassword, type PasswordChange } from './change-password.ts';
import { type Credentials, logIn } from './log-in.ts';
import { LoginAttempts } from './login-attempts.ts';
import { currentSession } from './require-session.ts';
import { clearSessionCookie, setSessionCookie } from './session-cookie.ts';
import { deleteSession } from './sessions.ts';

export function createAuthRouter(
  db: Database,
  { cookieSecure }: Pick<Config, 'cookieSecure'>,
): Router {
  const router = Router();
  const loginAttempts = new LoginAttempts();

  router.post('/login', async (req, res) => {
    const { employee, token } = await logIn(
      db,
      loginAttempts,
      parseCredentials(req.body),
    );
    setSessionCookie(res, token, cookieSecure);
    res.json(employee);
  });

  router.post('/logout', (_req, res) => {
    deleteSession(db, currentSession(res).tokenHash);
    clearSessionCookie(res, cookieSecure);
    res.status(204).end();
  });

  router.get('/me', (_req, res) => {
    res.json(currentSession(res).employee);
  });

  router.put('/password', async (req, res) => {
    await changePassword(
      db,
      loginAttempts,
      currentSession(res),
      parsePasswordChange(req.body),
    );
    res.status(204).end();
  });

  return router;
}

function parseCredentials(body: unknown): Credentials {
  const { username, password } = parseFields(body, ['username', 'password']);
  return {
    username: parseText('username', username, MAX_USERNAME_LENGTH),
    password: parseText('password', password, MAX_PASSWORD_LENGTH),
  };
}

function parsePasswordChange(body: unknown): PasswordChange {
  const { currentPassword, newPassword } = parseFields(body, [
    'currentPassword',
    'newPassword',
  ]);
  return {
    currentPassword: parseText(
      'currentPassword',
      currentPassword,
      MAX_PASSWORD_LENGTH,
    ),
    newPassword: parseString('newPassword', newPassword),
  };
}

function parseText(field: string, value: unknown, maxLength: number): string {
  if (typeof value !== 'string' || value === '' || value.length > maxLength) {
    throw validationError(
      `"${field}" must be a string of 1 to ${maxLength} characters`,
    );
  }
  return value;
}
