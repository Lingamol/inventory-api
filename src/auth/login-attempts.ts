import { ApiError } from '../errors.ts';

const MAX_FAILURES = 5;
const WINDOW_MS = 15 * 60 * 1000;

/**
 * Limits failed logins and wrong current passwords per normalized username.
 * Kept in memory only.
 */
export class LoginAttempts {
  /** Attempt times by username. The latest attempt is always last. */
  readonly #attempts = new Map<string, number[]>();

  /**
   * Counts an attempt as failed until `clear` is called, or throws when the
   * username is locked. Call it before verifying the password, so that parallel
   * requests cannot exceed the limit.
   */
  countOrThrow(username: string): void {
    const now = Date.now();
    this.#removeOld(now);
    const attempts = this.#attempts.get(username) ?? [];
    const lockedUntil = (attempts[MAX_FAILURES - 1] ?? -Infinity) + WINDOW_MS;
    if (now < lockedUntil) {
      throw tooManyAttempts(lockedUntil - now);
    }
    const recent = attempts.filter((time) => time > now - WINDOW_MS);
    // Deleted first, because setting an existing key does not move it to the end.
    this.#attempts.delete(username);
    this.#attempts.set(username, [...recent, now]);
  }

  clear(username: string): void {
    this.#attempts.delete(username);
  }

  #removeOld(now: number): void {
    for (const [username, attempts] of this.#attempts) {
      if ((attempts.at(-1) ?? 0) > now - WINDOW_MS) {
        return;
      }
      this.#attempts.delete(username);
    }
  }
}

function tooManyAttempts(retryAfterMs: number): ApiError {
  return new ApiError(
    429,
    'TOO_MANY_ATTEMPTS',
    'Too many failed login attempts, try again later',
    { 'Retry-After': String(Math.ceil(retryAfterMs / 1000)) },
  );
}
