import type { Server } from 'node:http';

/**
 * Stops accepting requests and resolves when all connections are closed.
 * Connections still open after `graceMs` are dropped, because a silent client
 * would otherwise block shutdown forever.
 */
export function closeServer(server: Server, graceMs: number): Promise<void> {
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      server.closeAllConnections();
    }, graceMs);
    server.close(() => {
      clearTimeout(timer);
      resolve();
    });
  });
}
