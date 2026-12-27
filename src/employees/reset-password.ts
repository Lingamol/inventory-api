import { eq } from 'drizzle-orm';
import type { LoginAttempts } from '../auth/login-attempts.ts';
import { recheckAdmin } from '../auth/require-admin.ts';
import {
  type CurrentSession,
  deleteEmployeeSessions,
} from '../auth/sessions.ts';
import type { Database } from '../db/database.ts';
import { employees } from '../db/schema.ts';
import { employeeNotFound } from './employee.ts';
import { hashPassword, validateNewPassword } from './password.ts';

/**
 * Replaces the password of an employee, ends all of their sessions and unlocks
 * their username. Does not activate a deactivated employee. `caller` is the
 * session of the admin who resets the password.
 */
export async function resetPassword(
  db: Database,
  attempts: LoginAttempts,
  caller: CurrentSession,
  id: number,
  password: string,
): Promise<void> {
  validateNewPassword(password);
  const passwordHash = await hashPassword(password);

  const { username } = db.transaction((tx) => {
    recheckAdmin(tx, caller);
    const employee = tx
      .update(employees)
      .set({ passwordHash })
      .where(eq(employees.id, id))
      .returning({ username: employees.username })
      .get();
    // The types miss that an unknown id returns no row.
    if (employee === undefined) {
      throw employeeNotFound();
    }
    deleteEmployeeSessions(tx, id);
    return employee;
  });
  attempts.clear(username);
}
