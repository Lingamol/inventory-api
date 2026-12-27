import { Router } from 'express';
import type { Config } from '../config.ts';
import type { Database } from '../db/database.ts';
import { MAX_PASSWORD_LENGTH } from '../employees/password.ts';
import { MAX_USERNAME_LENGTH } from '../employees/username.ts';
import { ApiError } from '../errors.ts';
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

  return router;
}

function parseCredentials(body: unknown): Credentials {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    throw validationError('Request body must be a JSON object');
  }
  const { username, password, ...unknown } = body as Record<string, unknown>;
  if (Object.keys(unknown).length > 0) {
    throw validationError('Only "username" and "password" are allowed');
  }
  return {
    username: parseText('username', username, MAX_USERNAME_LENGTH),
    password: parseText('password', password, MAX_PASSWORD_LENGTH),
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

function validationError(message: string): ApiError {
  return new ApiError(400, 'VALIDATION_ERROR', message);
}
