import { validationError } from './errors.ts';

/** Converts a code to its stored form in upper case, or throws when it is invalid. */
export function parseCode(
  name: string,
  input: string,
  maxLength: number,
): string {
  const code = input.trim().toUpperCase();
  if (!/^[A-Z0-9._/-]+$/.test(code) || code.length > maxLength) {
    throw validationError(
      `${name} must be 1 to ${maxLength} characters from A-Z, 0-9, ".", "_", "-" and "/"`,
    );
  }
  return code;
}

/**
 * Tells whether a text has a letter of another script. Letters and accents that
 * scripts share, such as the micro sign and combining accents, do not count.
 */
export function hasNonLatinLetter(text: string): boolean {
  return /(?![\p{Script=Latin}\p{Script=Common}\p{Script=Inherited}])[\p{L}\p{M}]/u.test(
    text,
  );
}
