import { createInterface } from 'node:readline/promises';
import { Writable } from 'node:stream';
import { loadConfig } from '../config.ts';
import { openDatabase } from '../db/database.ts';
import { type CreateAdminInput, createAdmin } from './create-admin.ts';

try {
  if (!process.stdin.isTTY || !process.stdout.isTTY) {
    throw new Error('This command needs an interactive terminal');
  }
  const { databasePath } = loadConfig(process.env);
  console.log(`Database: ${databasePath}`);

  const input = await promptForAdmin();
  const { db, close } = openDatabase(databasePath);
  try {
    const admin = await createAdmin(db, input);
    console.log(`Admin "${admin.username}" created`);
  } finally {
    close();
  }
} catch (error) {
  console.error(
    `Admin not created: ${error instanceof Error ? error.message : error}`,
  );
  process.exitCode = 1;
}

async function promptForAdmin(): Promise<CreateAdminInput> {
  // readline echoes what is typed to its output, so hiding means dropping it.
  let hidden = false;
  const output = new Writable({
    write(chunk, _encoding, callback) {
      if (!hidden) {
        process.stdout.write(chunk);
      }
      callback();
    },
  });
  const readline = createInterface({
    input: process.stdin,
    output,
    terminal: true,
    // Otherwise the arrow keys could recall the password.
    historySize: 0,
  });
  // Ctrl+C and Ctrl+D close readline but leave its question pending.
  const cancelled = new AbortController();
  readline.once('close', () => {
    cancelled.abort();
  });

  async function ask(question: string): Promise<string> {
    try {
      return await readline.question(question, { signal: cancelled.signal });
    } catch (error) {
      if (cancelled.signal.aborted) {
        throw new Error('Cancelled');
      }
      throw error;
    }
  }

  async function askHidden(question: string): Promise<string> {
    process.stdout.write(question);
    hidden = true;
    try {
      return await ask('');
    } finally {
      hidden = false;
      process.stdout.write('\n');
    }
  }

  try {
    return {
      username: await ask('Username: '),
      password: await askHidden('Password: '),
      passwordConfirmation: await askHidden('Repeat password: '),
    };
  } finally {
    readline.close();
  }
}
