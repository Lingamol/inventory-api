import { validationError } from '../errors.ts';

const MIN_LENGTH = 3;
export const MAX_USERNAME_LENGTH = 32;

/** Makes a username independent of letter case, without checking its format. */
export function normalizeUsername(input: string): string {
  return input.toLowerCase();
}

/** Converts a username to its stored form, or throws when it is invalid. */
export function parseUsername(input: string): string {
  const username = normalizeUsername(input);
  if (
    !/^[a-z0-9._-]+$/.test(username) ||
    username.length < MIN_LENGTH ||
    username.length > MAX_USERNAME_LENGTH
  ) {
    throw validationError(
      `Username must be ${MIN_LENGTH} to ${MAX_USERNAME_LENGTH} characters from a-z, 0-9, ".", "_" and "-"`,
    );
  }
  return username;
}
