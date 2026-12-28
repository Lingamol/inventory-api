import express, { type RequestHandler } from 'express';
import { ApiError, validationError } from './errors.ts';

const parseJson = express.json();

/** Parses a JSON body and reports the client's mistakes as client errors. */
export const jsonBody: RequestHandler = (req, res, next) => {
  parseJson(req, res, (error?: unknown) => {
    next(error === undefined ? undefined : toClientError(error));
  });
};

/**
 * Returns the fields of a JSON object that has no other fields than `names`.
 * `subject` names the object in the error message.
 */
export function parseFields<Name extends string>(
  body: unknown,
  names: readonly Name[],
  subject = 'Request body',
): Partial<Record<Name, unknown>> {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    throw validationError(`${subject} must be a JSON object`);
  }
  const allowed: readonly string[] = names;
  if (Object.keys(body).some((name) => !allowed.includes(name))) {
    const list = new Intl.ListFormat('en').format(
      names.map((name) => `"${name}"`),
    );
    throw validationError(`Only ${list} are allowed`);
  }
  return body as Partial<Record<Name, unknown>>;
}

/** Returns the value of a field, or throws when it is not a string. */
export function parseString(field: string, value: unknown): string {
  if (typeof value !== 'string') {
    throw validationError(`"${field}" must be a string`);
  }
  return value;
}

/** Returns the value of a field, or throws when it is not a boolean. */
export function parseBoolean(field: string, value: unknown): boolean {
  if (typeof value !== 'boolean') {
    throw validationError(`"${field}" must be true or false`);
  }
  return value;
}

function toClientError(error: unknown): unknown {
  const status = (error as { status?: unknown }).status;
  if (status === 413) {
    return new ApiError(413, 'PAYLOAD_TOO_LARGE', 'Request body is too large');
  }
  // Includes 415, for an unsupported charset or compression.
  if (typeof status === 'number' && status >= 400 && status < 500) {
    return validationError('Request body must be valid JSON');
  }
  return error;
}
