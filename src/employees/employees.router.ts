import { Router } from 'express';
import { requireAdmin } from '../auth/require-admin.ts';
import type { Database } from '../db/database.ts';
import { employees } from '../db/schema.ts';
import { validationError } from '../errors.ts';
import { parseFields } from '../json-body.ts';
import { type CreateEmployeeInput, createEmployee } from './create-employee.ts';
import { employeeColumns, parseRole } from './employee.ts';

export function createEmployeesRouter(db: Database): Router {
  const router = Router();

  // Applies to every endpoint below.
  router.use(requireAdmin);

  router.get('/', (_req, res) => {
    res.json(
      db
        .select(employeeColumns)
        .from(employees)
        .orderBy(employees.username)
        .all(),
    );
  });

  router.post('/', async (req, res) => {
    const employee = await createEmployee(db, parseNewEmployee(req.body));
    res.status(201).json(employee);
  });

  return router;
}

function parseNewEmployee(body: unknown): CreateEmployeeInput {
  const { username, password, role } = parseFields(body, [
    'username',
    'password',
    'role',
  ]);
  return {
    username: parseString('username', username),
    password: parseString('password', password),
    role: parseRole(role),
  };
}

function parseString(field: string, value: unknown): string {
  if (typeof value !== 'string') {
    throw validationError(`"${field}" must be a string`);
  }
  return value;
}
