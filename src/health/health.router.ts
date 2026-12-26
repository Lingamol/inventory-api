import { sql } from 'drizzle-orm';
import { Router } from 'express';
import type { Database } from '../db/database.ts';

export function createHealthRouter(db: Database): Router {
  const router = Router();

  router.get('/', (_req, res) => {
    try {
      // Unlike `SELECT 1`, this reads the database file.
      db.get(sql`select count(*) from sqlite_schema`);
      res.json({ status: 'ok' });
    } catch (error) {
      console.error('Health check failed:', error);
      res.status(503).json({ status: 'error' });
    }
  });

  return router;
}
