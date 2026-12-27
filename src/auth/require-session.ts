import type { RequestHandler, Response } from 'express';
import type { Database } from '../db/database.ts';
import { ApiError } from '../errors.ts';
import { readSessionCookie } from './session-cookie.ts';
import { type CurrentSession, findSession } from './sessions.ts';

/** Matched exactly, so that any other spelling of a path needs a session. */
const PUBLIC_ROUTES = new Set(['GET /health', 'POST /auth/login']);

/** Rejects every request without a valid session, except to public routes. */
export function requireSession(db: Database): RequestHandler {
  return (req, res, next) => {
    if (PUBLIC_ROUTES.has(`${req.method} ${req.path}`)) {
      next();
      return;
    }
    const token = readSessionCookie(req);
    const session = token ? findSession(db, token) : undefined;
    if (session === undefined) {
      throw unauthenticated();
    }
    res.locals.session = session;
    next();
  };
}

/** The session of the current request. Not available on public routes. */
export function currentSession(res: Response): CurrentSession {
  return res.locals.session;
}

export function unauthenticated(): ApiError {
  return new ApiError(401, 'UNAUTHENTICATED', 'Login required');
}
