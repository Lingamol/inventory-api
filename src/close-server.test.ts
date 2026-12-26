import { once } from 'node:events';
import { createServer } from 'node:http';
import { type AddressInfo, connect } from 'node:net';
import { expect, test } from 'vitest';
import { closeServer } from './close-server.ts';

test('closes even when a client keeps a silent connection open', async () => {
  const server = createServer().listen(0);
  await once(server, 'listening');
  const accepted = once(server, 'connection');
  const socket = connect((server.address() as AddressInfo).port);
  socket.on('error', () => {});

  try {
    await accepted;
    await closeServer(server, 50);
    expect(server.listening).toBe(false);
  } finally {
    socket.destroy();
  }
}, 2000);
