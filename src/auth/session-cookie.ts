import type { CookieOptions, Request, Response } from 'express';
import { SESSION_LIFETIME_MS } from './sessions.ts';

const COOKIE_NAME = 'session';

export function readSessionCookie(req: Request): string | undefined {
  const prefix = `${COOKIE_NAME}=`;
  return req.headers.cookie
    ?.split(';')
    .map((pair) => pair.trim())
    .find((pair) => pair.startsWith(prefix))
    ?.slice(prefix.length);
}

export function setSessionCookie(
  res: Response,
  token: string,
  secure: boolean,
): void {
  res.cookie(COOKIE_NAME, token, {
    ...cookieOptions(secure),
    maxAge: SESSION_LIFETIME_MS,
  });
}

export function clearSessionCookie(res: Response, secure: boolean): void {
  res.clearCookie(COOKIE_NAME, cookieOptions(secure));
}

function cookieOptions(secure: boolean): CookieOptions {
  return { httpOnly: true, sameSite: 'strict', path: '/', secure };
}
