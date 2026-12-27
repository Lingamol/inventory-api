import { randomBytes, type ScryptOptions, scrypt } from 'node:crypto';
import { promisify } from 'node:util';

const scryptAsync = promisify<string, Buffer, number, ScryptOptions, Buffer>(
  scrypt,
);

// OWASP recommendation for scrypt: N=2^17, r=8, p=1.
const COST = 2 ** 17;
const BLOCK_SIZE = 8;
const PARALLELIZATION = 1;
const SALT_BYTES = 16;
const KEY_BYTES = 32;

const MIN_LENGTH = 12;
const MAX_LENGTH = 128;

/** Throws when a new password breaks the length rule. */
export function validateNewPassword(password: string): void {
  if (password.length < MIN_LENGTH || password.length > MAX_LENGTH) {
    throw new Error(
      `Password must be ${MIN_LENGTH} to ${MAX_LENGTH} characters long`,
    );
  }
}

/** Returns `scrypt$N$r$p$salt$key`, with the salt and key in base64. */
export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(SALT_BYTES);
  const key = await scryptAsync(password, salt, KEY_BYTES, {
    N: COST,
    r: BLOCK_SIZE,
    p: PARALLELIZATION,
    // scrypt needs about 128 * N * r bytes, above the Node.js default limit.
    maxmem: 2 * 128 * COST * BLOCK_SIZE,
  });
  return [
    'scrypt',
    COST,
    BLOCK_SIZE,
    PARALLELIZATION,
    salt.toString('base64'),
    key.toString('base64'),
  ].join('$');
}
