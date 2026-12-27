import { sql } from 'drizzle-orm';
import type { Database } from '../db/database.ts';
import { employees } from '../db/schema.ts';
import { type Employee, employeeColumns } from './employee.ts';
import { hashPassword, validateNewPassword } from './password.ts';
import { parseUsername } from './username.ts';

export interface CreateAdminInput {
  username: string;
  password: string;
  passwordConfirmation: string;
}

/** Creates an active admin. Never changes an existing employee. */
export async function createAdmin(
  db: Database,
  input: CreateAdminInput,
): Promise<Employee> {
  const username = parseUsername(input.username);
  validateNewPassword(input.password);
  if (input.password !== input.passwordConfirmation) {
    throw new Error('Passwords do not match');
  }
  checkMigrated(db);

  const passwordHash = await hashPassword(input.password);
  const admin = db
    .insert(employees)
    .values({ username, passwordHash, role: 'admin' })
    .onConflictDoNothing({ target: employees.username })
    .returning(employeeColumns)
    .get();
  // The types miss that a conflict returns no row.
  if (admin === undefined) {
    throw new Error(`Username "${username}" is taken`);
  }
  return admin;
}

function checkMigrated(db: Database): void {
  const table = db.get(
    sql`select 1 from sqlite_schema where type = 'table' and name = 'employees'`,
  );
  if (table === undefined) {
    throw new Error(
      'The database is not migrated. Run "npm run db:migrate" first',
    );
  }
}
