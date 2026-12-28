import { index, integer, sqliteTable, text } from 'drizzle-orm/sqlite-core';
import type { Reason } from '../documents/document-fields.ts';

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

export const documents = sqliteTable(
  'documents',
  {
    id: integer('id').primaryKey(),
    kind: text('kind', { enum: ['receipt', 'issue'] }).notNull(),
    reason: text('reason').$type<Reason>().notNull(),
    /** Always upper case, so that comparison does not depend on letter case. */
    documentNumber: text('document_number'),
    /** `YYYY-MM-DD`, as written on the paper. */
    documentDate: text('document_date'),
    note: text('note'),
    /** Always lower case. Made by the client and never used again. */
    idempotencyKey: text('idempotency_key').notNull().unique(),
    recordedBy: integer('recorded_by')
      .notNull()
      .references(() => employees.id),
    recordedAt: integer('recorded_at', { mode: 'timestamp_ms' }).notNull(),
    cancelledBy: integer('cancelled_by').references(() => employees.id),
    cancelledAt: integer('cancelled_at', { mode: 'timestamp_ms' }),
  },
  (table) => [
    index('documents_number_date_index').on(
      table.documentNumber,
      table.documentDate,
    ),
  ],
);

export const movements = sqliteTable(
  'movements',
  {
    id: integer('id').primaryKey(),
    documentId: integer('document_id')
      .notNull()
      .references(() => documents.id),
    productId: integer('product_id')
      .notNull()
      .references(() => products.id),
    /** In thousandths of the unit. The document's kind gives the direction. */
    quantity: integer('quantity').notNull(),
  },
  (table) => [
    index('movements_document_id_index').on(table.documentId),
    index('movements_product_id_index').on(table.productId),
  ],
);
