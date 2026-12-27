import { sql } from 'drizzle-orm';
import type { Database } from '../db/database.ts';
import { createEmployee } from './create-employee.ts';
import type { Employee } from './employee.ts';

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
  if (input.password !== input.passwordConfirmation) {
    throw new Error('Passwords do not match');
  }
  checkMigrated(db);

  return createEmployee(db, null, {
    username: input.username,
    password: input.password,
    role: 'admin',
  });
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
