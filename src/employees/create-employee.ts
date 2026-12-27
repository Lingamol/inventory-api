import { recheckAdmin } from '../auth/require-admin.ts';
import type { CurrentSession } from '../auth/sessions.ts';
import type { Database } from '../db/database.ts';
import { employees } from '../db/schema.ts';
import { ApiError } from '../errors.ts';
import { type Employee, employeeColumns } from './employee.ts';
import { hashPassword, validateNewPassword } from './password.ts';
import { parseUsername } from './username.ts';

export interface CreateEmployeeInput {
  username: string;
  password: string;
  role: Employee['role'];
}

/**
 * Creates an active employee. Never changes an existing one. `caller` is the
 * session of the admin who creates the employee, or `null` for a command that
 * runs on the server without a session.
 */
export async function createEmployee(
  db: Database,
  caller: CurrentSession | null,
  input: CreateEmployeeInput,
): Promise<Employee> {
  const username = parseUsername(input.username);
  validateNewPassword(input.password);

  const passwordHash = await hashPassword(input.password);
  const employee = db.transaction((tx) => {
    if (caller !== null) {
      recheckAdmin(tx, caller);
    }
    return tx
      .insert(employees)
      .values({ username, passwordHash, role: input.role })
      .onConflictDoNothing({ target: employees.username })
      .returning(employeeColumns)
      .get();
  });
  // The types miss that a conflict returns no row.
  if (employee === undefined) {
    throw new ApiError(
      409,
      'USERNAME_TAKEN',
      `Username "${username}" is taken`,
    );
  }
  return employee;
}
