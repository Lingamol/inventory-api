import { createApp } from './app.ts';
import { closeServer } from './close-server.ts';
import { loadConfig } from './config.ts';
import { openDatabase } from './db/database.ts';

const SHUTDOWN_GRACE_MS = 5000;

const config = loadConfig(process.env);
const { db, close } = openDatabase(config.databasePath);
console.log(`Database: ${config.databasePath}`);

const server = createApp(db, config).listen(config.port, (error) => {
  if (error) {
    console.error('Server failed to start:', error);
    close();
    process.exitCode = 1;
    return;
  }
  console.log(`Server listening on http://localhost:${config.port}`);
});

async function shutdown(): Promise<void> {
  console.log('Shutting down');
  await closeServer(server, SHUTDOWN_GRACE_MS);
  close();
}

process.once('SIGINT', shutdown);
process.once('SIGTERM', shutdown);
