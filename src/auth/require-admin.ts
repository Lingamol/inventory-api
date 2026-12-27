import type { RequestHandler } from 'express';
import type { Database } from '../db/database.ts';
import type { Employee } from '../employees/employee.ts';
import { ApiError } from '../errors.ts';
import { currentSession, unauthenticated } from './require-session.ts';
import { type CurrentSession, findSessionByHash } from './sessions.ts';

/** Rejects employees who are not admins. Needs a session, so not for public routes. */
export const requireAdmin: RequestHandler = (_req, res, next) => {
  checkAdmin(currentSession(res).employee);
  next();
};

/**
 * Throws when the caller has lost their session or the admin role since the
 * request was accepted. Call it in the transaction that saves a change after
 * asynchronous work, such as password hashing.
 */
export function recheckAdmin(
  db: Pick<Database, 'select'>,
  caller: CurrentSession,
): void {
  const session = findSessionByHash(db, caller.tokenHash);
  if (session === undefined) {
    throw unauthenticated();
  }
  checkAdmin(session.employee);
}

function checkAdmin(employee: Employee): void {
  if (employee.role !== 'admin') {
    throw new ApiError(403, 'FORBIDDEN', 'Admin role required');
  }
}
