import { integer, sqliteTable, text } from 'drizzle-orm/sqlite-core';

export const employees = sqliteTable('employees', {
  id: integer('id').primaryKey(),
  /** Always lower case, so that uniqueness does not depend on letter case. */
  username: text('username').notNull().unique(),
  passwordHash: text('password_hash').notNull(),
  role: text('role', { enum: ['admin', 'storekeeper'] }).notNull(),
  active: integer('active', { mode: 'boolean' }).notNull().default(true),
  createdAt: integer('created_at', { mode: 'timestamp' })
    .notNull()
    .$defaultFn(() => new Date()),
});

export const sessions = sqliteTable('sessions', {
  /** SHA-256 of the token. The raw token exists only in the cookie. */
  tokenHash: text('token_hash').primaryKey(),
  employeeId: integer('employee_id')
    .notNull()
    .references(() => employees.id),
  /** In milliseconds, so that a session lasts exactly seven days. */
  expiresAt: integer('expires_at', { mode: 'timestamp_ms' }).notNull(),
  createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
});

export const products = sqliteTable('products', {
  id: integer('id').primaryKey(),
  /** Always upper case, so that uniqueness does not depend on letter case. */
  sku: text('sku').notNull().unique(),
  name: text('name').notNull(),
  unit: text('unit', { enum: ['pcs', 'kg', 'g', 'l', 'ml', 'm'] }).notNull(),
  active: integer('active', { mode: 'boolean' }).notNull().default(true),
  createdAt: integer('created_at', { mode: 'timestamp' })
    .notNull()
    .$defaultFn(() => new Date()),
});
