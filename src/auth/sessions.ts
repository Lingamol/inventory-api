import { createHash, randomBytes } from 'node:crypto';
import { and, eq, gt, lte, ne } from 'drizzle-orm';
import type { Database } from '../db/database.ts';
import { employees, sessions } from '../db/schema.ts';
import { type Employee, employeeColumns } from '../employees/employee.ts';

export const SESSION_LIFETIME_MS = 7 * 24 * 60 * 60 * 1000;

const TOKEN_BYTES = 32;

export interface CurrentSession {
  tokenHash: string;
  employee: Employee;
}

/** Finds the session of a token, if it has not expired and its employee is active. */
export function findSession(
  db: Database,
  token: string,
): CurrentSession | undefined {
  return findSessionByHash(db, hashToken(token));
}

/** Like `findSession`, for a token hash that is already known. */
export function findSessionByHash(
  db: Pick<Database, 'select'>,
  tokenHash: string,
): CurrentSession | undefined {
  const employee = db
    .select(employeeColumns)
    .from(sessions)
    .innerJoin(employees, eq(employees.id, sessions.employeeId))
    .where(
      and(
        eq(sessions.tokenHash, tokenHash),
        gt(sessions.expiresAt, new Date()),
        eq(employees.active, true),
      ),
    )
    .get();
  return employee && { tokenHash, employee };
}

/** Returns the token of a new session. Also deletes all expired sessions. */
export function createSession(
  db: Pick<Database, 'insert' | 'delete'>,
  employeeId: number,
): string {
  const token = randomBytes(TOKEN_BYTES).toString('base64url');
  const createdAt = new Date();
  db.delete(sessions).where(lte(sessions.expiresAt, createdAt)).run();
  db.insert(sessions)
    .values({
      tokenHash: hashToken(token),
      employeeId,
      expiresAt: new Date(createdAt.getTime() + SESSION_LIFETIME_MS),
      createdAt,
    })
    .run();
  return token;
}

export function deleteSession(db: Database, tokenHash: string): void {
  db.delete(sessions).where(eq(sessions.tokenHash, tokenHash)).run();
}

/** Ends the sessions of an employee on all clients. */
export function deleteEmployeeSessions(
  db: Pick<Database, 'delete'>,
  employeeId: number,
): void {
  db.delete(sessions).where(eq(sessions.employeeId, employeeId)).run();
}

/** Ends the sessions of an employee, except the one with this token hash. */
export function deleteOtherSessions(
  db: Pick<Database, 'delete'>,
  employeeId: number,
  tokenHash: string,
): void {
  db.delete(sessions)
    .where(
      and(
        eq(sessions.employeeId, employeeId),
        ne(sessions.tokenHash, tokenHash),
      ),
    )
    .run();
}

function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}
