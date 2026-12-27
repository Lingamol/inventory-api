import type { RequestHandler } from 'express';
import { ApiError } from '../errors.ts';
import { currentSession } from './require-session.ts';

/** Rejects employees who are not admins. Needs a session, so not for public routes. */
export const requireAdmin: RequestHandler = (_req, res, next) => {
  if (currentSession(res).employee.role !== 'admin') {
    throw new ApiError(403, 'FORBIDDEN', 'Admin role required');
  }
  next();
};
