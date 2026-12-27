import type { RequestHandler } from 'express';
import type { Employee } from '../employees/employee.ts';
import { ApiError } from '../errors.ts';
import { currentSession } from './require-session.ts';

/** Rejects employees who are not admins. Needs a session, so not for public routes. */
export const requireAdmin: RequestHandler = (_req, res, next) => {
  checkAdmin(currentSession(res).employee);
  next();
};

/** Throws when the employee is not an admin. */
export function checkAdmin(employee: Employee): void {
  if (employee.role !== 'admin') {
    throw new ApiError(403, 'FORBIDDEN', 'Admin role required');
  }
}
