import { validationError } from './errors.ts';

/** Returns the id in a path. `entity` starts the message when it is invalid. */
export function parseId(entity: string, value: string): number {
  const id = Number(value);
  if (!/^[1-9]\d*$/.test(value) || !Number.isSafeInteger(id)) {
    throw validationError(`${entity} id must be a positive integer`);
  }
  return id;
}
