import { and, eq } from 'drizzle-orm';
import type { Database } from '../db/database.ts';
import { employees } from '../db/schema.ts';
import {
  hashPassword,
  validateNewPassword,
  verifyPassword,
} from '../employees/password.ts';
import { ApiError } from '../errors.ts';
import type { LoginAttempts } from './login-attempts.ts';
import { unauthenticated } from './require-session.ts';
import {
  type CurrentSession,
  deleteOtherSessions,
  findSessionByHash,
} from './sessions.ts';

export interface PasswordChange {
  currentPassword: string;
  newPassword: string;
}

/**
 * Replaces the password of the employee and ends their other sessions. Throws and
 * changes nothing when the current password is wrong or the username is locked.
 */
export async function changePassword(
  db: Database,
  attempts: LoginAttempts,
  { employee, tokenHash }: CurrentSession,
  { currentPassword, newPassword }: PasswordChange,
): Promise<void> {
  validateNewPassword(newPassword);
  attempts.countOrThrow(employee.username);

  const stored = db
    .select({ passwordHash: employees.passwordHash })
    .from(employees)
    .where(eq(employees.id, employee.id))
    .get();
  if (
    stored === undefined ||
    !(await verifyPassword(currentPassword, stored.passwordHash))
  ) {
    throw wrongCurrentPassword();
  }
  const passwordHash = await hashPassword(newPassword);

  db.transaction((tx) => {
    // The session may have ended or the password may have changed while the
    // passwords were being verified and hashed.
    if (findSessionByHash(tx, tokenHash) === undefined) {
      throw unauthenticated();
    }
    const { changes } = tx
      .update(employees)
      .set({ passwordHash })
      .where(
        and(
          eq(employees.id, employee.id),
          eq(employees.passwordHash, stored.passwordHash),
        ),
      )
      .run();
    if (changes === 0) {
      throw wrongCurrentPassword();
    }
    deleteOtherSessions(tx, employee.id, tokenHash);
  });
  attempts.clear(employee.username);
}

function wrongCurrentPassword(): ApiError {
  return new ApiError(401, 'INVALID_CREDENTIALS', 'Wrong current password');
}
