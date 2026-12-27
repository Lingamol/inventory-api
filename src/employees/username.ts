/** Converts a username to its stored form, or throws when it is invalid. */
export function parseUsername(input: string): string {
  const username = input.toLowerCase();
  if (!/^[a-z0-9._-]{3,32}$/.test(username)) {
    throw new Error(
      'Username must be 3 to 32 characters from a-z, 0-9, ".", "_" and "-"',
    );
  }
  return username;
}
