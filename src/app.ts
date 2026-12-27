import express, { type Express } from 'express';
import { createAuthRouter } from './auth/auth.router.ts';
import { LoginAttempts } from './auth/login-attempts.ts';
import { requireSession } from './auth/require-session.ts';
import type { Config } from './config.ts';
import type { Database } from './db/database.ts';
import { createDocumentsRouter } from './documents/documents.router.ts';
import { createEmployeesRouter } from './employees/employees.router.ts';
import { errorHandler, notFoundHandler } from './errors.ts';
import { createHealthRouter } from './health/health.router.ts';
import { jsonBody } from './json-body.ts';
import { createProductsRouter } from './products/products.router.ts';

export type AppOptions = Pick<Config, 'cookieSecure'>;

export function createApp(db: Database, options: AppOptions): Express {
  const app = express();
  const loginAttempts = new LoginAttempts();

  // Stays first, so that every route added below is protected.
  app.use(requireSession(db));

  app.use('/health', createHealthRouter(db));
  app.use(jsonBody);
  // Checked again, because the employee may have been deactivated or demoted while
  // the body was being received.
  app.use(requireSession(db));
  app.use('/auth', createAuthRouter(db, loginAttempts, options));
  app.use('/employees', createEmployeesRouter(db, loginAttempts));
  app.use('/products', createProductsRouter(db));
  app.use(createDocumentsRouter(db));

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
