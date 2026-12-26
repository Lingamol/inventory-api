import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { defineConfig } from 'drizzle-kit';
import { loadConfig } from './src/config.ts';

const { databasePath } = loadConfig(process.env);

// SQLite creates a missing file but not a missing directory.
mkdirSync(dirname(databasePath), { recursive: true });

export default defineConfig({
  dialect: 'sqlite',
  schema: './src/db/schema.ts',
  out: './drizzle',
  dbCredentials: { url: databasePath },
});
