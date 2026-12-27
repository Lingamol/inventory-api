import { migrate } from 'drizzle-orm/better-sqlite3/migrator';
import type { Database } from '../db/database.ts';

/** Applies the real migrations, which also checks them. */
export function migrateDatabase(db: Database): void {
  migrate(db, { migrationsFolder: './drizzle' });
}
