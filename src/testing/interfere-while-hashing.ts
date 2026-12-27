import { once } from 'node:events';
import { createServer, type Server } from 'node:http';
import type { Express } from 'express';
import type { Response } from 'supertest';

/**
 * Sends one request and calls `interfere` right after its password hashing has
 * started. When the request verifies a stored password hash, that hash must have
 * the default cost, not `CHEAP_HASH`, so that hashing is still running.
 */
export async function interfereWhileHashing(
  app: Express,
  interfere: () => void,
  send: (server: Server) => PromiseLike<Response>,
): Promise<Response> {
  const server = createServer(app).listen(0);
  await once(server, 'listening');
  let interfered = false;
  server.prependListener('request', (req) => {
    // The body is complete, so hashing has started by the next turn.
    req.once('end', () => {
      setImmediate(() => {
        interfere();
        interfered = true;
      });
    });
  });

  try {
    const response = await send(server);
    if (!interfered) {
      throw new Error('The request finished before the interference');
    }
    return response;
  } finally {
    server.close();
  }
}
