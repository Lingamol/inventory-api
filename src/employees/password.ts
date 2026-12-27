import {
  randomBytes,
  type ScryptOptions,
  scrypt,
  timingSafeEqual,
} from 'node:crypto';
import { promisify } from 'node:util';
import { validationError } from '../errors.ts';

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
export const MAX_PASSWORD_LENGTH = 128;

/** Throws when a new password breaks the length rule. */
export function validateNewPassword(password: string): void {
  if (password.length < MIN_LENGTH || password.length > MAX_PASSWORD_LENGTH) {
    throw validationError(
      `Password must be ${MIN_LENGTH} to ${MAX_PASSWORD_LENGTH} characters long`,
    );
  }
}

/** Returns `scrypt$N$r$p$salt$key`, with the salt and key in base64. */
export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(SALT_BYTES);
  const key = await deriveKey(password, salt, {
    N: COST,
    r: BLOCK_SIZE,
    p: PARALLELIZATION,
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

/** Checks a password against a hash, with the cost parameters of that hash. */
export async function verifyPassword(
  password: string,
  passwordHash: string,
): Promise<boolean> {
  const [algorithm, n, r, p, salt, key] = passwordHash.split('$');
  if (algorithm !== 'scrypt' || salt === undefined || key === undefined) {
    throw new Error('Unknown password hash format');
  }
  const actual = await deriveKey(password, Buffer.from(salt, 'base64'), {
    N: Number(n),
    r: Number(r),
    p: Number(p),
  });
  const expected = Buffer.from(key, 'base64');
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

function deriveKey(
  password: string,
  salt: Buffer,
  cost: { N: number; r: number; p: number },
): Promise<Buffer> {
  return scryptAsync(password, salt, KEY_BYTES, {
    ...cost,
    // scrypt needs about 128 * N * r bytes, above the Node.js default limit.
    maxmem: 2 * 128 * cost.N * cost.r,
  });
}
