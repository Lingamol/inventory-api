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

/** Creates an active employee. Never changes an existing one. */
export async function createEmployee(
  db: Database,
  input: CreateEmployeeInput,
): Promise<Employee> {
  const username = parseUsername(input.username);
  validateNewPassword(input.password);

  const passwordHash = await hashPassword(input.password);
  const employee = db
    .insert(employees)
    .values({ username, passwordHash, role: input.role })
    .onConflictDoNothing({ target: employees.username })
    .returning(employeeColumns)
    .get();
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
