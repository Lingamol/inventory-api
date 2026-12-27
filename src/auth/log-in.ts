import { and, eq } from 'drizzle-orm';
import type { Database } from '../db/database.ts';
import { employees } from '../db/schema.ts';
import { type Employee, employeeColumns } from '../employees/employee.ts';
import { hashPassword, verifyPassword } from '../employees/password.ts';
import { normalizeUsername } from '../employees/username.ts';
import { ApiError } from '../errors.ts';
import type { LoginAttempts } from './login-attempts.ts';
import { createSession } from './sessions.ts';

export interface Credentials {
  username: string;
  password: string;
}

/**
 * Creates a session. Throws the same error for every kind of wrong credentials,
 * and a different one when the username is locked.
 */
export async function logIn(
  db: Database,
  attempts: LoginAttempts,
  credentials: Credentials,
): Promise<{ employee: Employee; token: string }> {
  const { password } = credentials;
  const username = normalizeUsername(credentials.username);
  attempts.countOrThrow(username);

  const stored = db
    .select({ id: employees.id, passwordHash: employees.passwordHash })
    .from(employees)
    .where(eq(employees.username, username))
    .get();
  if (stored === undefined) {
    // Takes as long as a verification, so that timing reveals no usernames.
    await hashPassword(password);
    throw invalidCredentials();
  }
  if (!(await verifyPassword(password, stored.passwordHash))) {
    throw invalidCredentials();
  }

  const session = db.transaction((tx) => {
    // The employee may have changed while the password was being verified.
    const employee = tx
      .select(employeeColumns)
      .from(employees)
      .where(
        and(
          eq(employees.id, stored.id),
          eq(employees.passwordHash, stored.passwordHash),
          eq(employees.active, true),
        ),
      )
      .get();
    if (employee === undefined) {
      throw invalidCredentials();
    }
    return { employee, token: createSession(tx, employee.id) };
  });
  attempts.clear(username);
  return session;
}

function invalidCredentials(): ApiError {
  return new ApiError(401, 'INVALID_CREDENTIALS', 'Wrong username or password');
}
