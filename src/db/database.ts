import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import BetterSqlite3 from 'better-sqlite3';
import {
  type BetterSQLite3Database,
  drizzle,
} from 'drizzle-orm/better-sqlite3';

export type Database = BetterSQLite3Database;

export interface DatabaseConnection {
  db: Database;
  close: () => void;
}

/** Opens the database file, creating it and its directory when missing. */
export function openDatabase(path: string): DatabaseConnection {
  mkdirSync(dirname(path), { recursive: true });
  const client = new BetterSqlite3(path);
  return {
    db: drizzle(client),
    close: () => {
      client.close();
    },
  };
}
