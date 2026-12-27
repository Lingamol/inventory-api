import { employees } from '../db/schema.ts';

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
