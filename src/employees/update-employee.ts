import { and, eq } from 'drizzle-orm';
import { deleteEmployeeSessions } from '../auth/sessions.ts';
import type { Database } from '../db/database.ts';
import { employees } from '../db/schema.ts';
import { ApiError } from '../errors.ts';
import { type Employee, employeeColumns } from './employee.ts';

export type EmployeeChanges = Partial<Pick<Employee, 'role' | 'active'>>;

/**
 * Changes an employee. Deactivation also ends all of their sessions. Throws and
 * changes nothing when no active admin would be left.
 */
export function updateEmployee(
  db: Database,
  id: number,
  changes: EmployeeChanges,
): Employee {
  return db.transaction((tx) => {
    const employee = tx
      .update(employees)
      .set(changes)
      .where(eq(employees.id, id))
      .returning(employeeColumns)
      .get();
    // The types miss that an unknown id returns no row.
    if (employee === undefined) {
      throw new ApiError(404, 'EMPLOYEE_NOT_FOUND', 'Employee not found');
    }
    if (!employee.active) {
      deleteEmployeeSessions(tx, id);
    }

    // Checked after the change: throwing rolls the transaction back.
    const activeAdmin = tx
      .select({ id: employees.id })
      .from(employees)
      .where(and(eq(employees.role, 'admin'), eq(employees.active, true)))
      .limit(1)
      .get();
    if (activeAdmin === undefined) {
      throw new ApiError(
        409,
        'LAST_ADMIN',
        'At least one active admin must remain',
      );
    }
    return employee;
  });
}
