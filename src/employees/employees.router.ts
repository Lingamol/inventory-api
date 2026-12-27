import { Router } from 'express';
import { requireAdmin } from '../auth/require-admin.ts';
import type { Database } from '../db/database.ts';
import { employees } from '../db/schema.ts';
import { validationError } from '../errors.ts';
import { parseFields } from '../json-body.ts';
import { type CreateEmployeeInput, createEmployee } from './create-employee.ts';
import { employeeColumns, parseRole } from './employee.ts';
import { type EmployeeChanges, updateEmployee } from './update-employee.ts';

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

  router.patch('/:id', (req, res) => {
    const id = parseId(req.params.id);
    res.json(updateEmployee(db, id, parseChanges(req.body)));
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

function parseId(value: string): number {
  const id = Number(value);
  if (!/^[1-9]\d*$/.test(value) || !Number.isSafeInteger(id)) {
    throw validationError('Employee id must be a positive integer');
  }
  return id;
}

function parseChanges(body: unknown): EmployeeChanges {
  const { role, active } = parseFields(body, ['role', 'active']);
  if (role === undefined && active === undefined) {
    throw validationError('"role" or "active" is required');
  }
  return {
    ...(role !== undefined && { role: parseRole(role) }),
    ...(active !== undefined && { active: parseBoolean('active', active) }),
  };
}

function parseString(field: string, value: unknown): string {
  if (typeof value !== 'string') {
    throw validationError(`"${field}" must be a string`);
  }
  return value;
}

function parseBoolean(field: string, value: unknown): boolean {
  if (typeof value !== 'boolean') {
    throw validationError(`"${field}" must be true or false`);
  }
  return value;
}
