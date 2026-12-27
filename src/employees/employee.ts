import { employees } from '../db/schema.ts';
import { ApiError, validationError } from '../errors.ts';

/** An employee as responses show them, without the password hash. */
export type Employee = Pick<
  typeof employees.$inferSelect,
  'id' | 'username' | 'role' | 'active'
>;

export const employeeColumns = {
  id: employees.id,
  username: employees.username,
  role: employees.role,
  active: employees.active,
};

export function employeeNotFound(): ApiError {
  return new ApiError(404, 'EMPLOYEE_NOT_FOUND', 'Employee not found');
}

/** Returns a role, or throws when the value is not one. */
export function parseRole(value: unknown): Employee['role'] {
  const roles = employees.role.enumValues;
  const role = roles.find((name) => name === value);
  if (role === undefined) {
    throw validationError(
      `"role" must be one of: ${roles.map((name) => `"${name}"`).join(', ')}`,
    );
  }
  return role;
}
