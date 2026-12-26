import express from 'express';
import request from 'supertest';
import { afterEach, expect, test, vi } from 'vitest';
import { errorHandler, notFoundHandler } from './errors.ts';

afterEach(() => {
  vi.restoreAllMocks();
});

test('unknown routes return a JSON 404', async () => {
  const app = express().use(notFoundHandler);

  const response = await request(app).get('/unknown');

  expect(response.status).toBe(404);
  expect(response.body).toEqual({
    error: { code: 'NOT_FOUND', message: 'Route not found' },
  });
});

test('unexpected errors return a JSON 500 without details', async () => {
  const log = vi.spyOn(console, 'error').mockImplementation(() => {});
  const app = express()
    .get('/', () => {
      throw new Error('secret detail');
    })
    .use(errorHandler);

  const response = await request(app).get('/');

  expect(response.status).toBe(500);
  expect(response.body).toEqual({
    error: { code: 'INTERNAL_ERROR', message: 'Internal server error' },
  });
  expect(log).toHaveBeenCalledOnce();
});
