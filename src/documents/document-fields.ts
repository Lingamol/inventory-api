import { validationError } from '../errors.ts';
import { hasNonLatinLetter, parseCode } from '../text.ts';

const MAX_DOCUMENT_NUMBER_LENGTH = 64;
const MAX_NOTE_LENGTH = 500;

/** The reasons that each kind of document can have. */
export const REASONS = {
  receipt: [
    'supplier_delivery',
    'customer_return',
    'stocktake_surplus',
    'opening_stock',
    'other',
  ],
  issue: [
    'sale',
    'damage',
    'expiry',
    'loss',
    'supplier_return',
    'internal_use',
    'other',
  ],
} as const;

/** Returns a reason, or throws when the value is not one of `reasons`. */
export function parseReason<Reason extends string>(
  reasons: readonly Reason[],
  value: unknown,
): Reason {
  const reason = reasons.find((name) => name === value);
  if (reason === undefined) {
    throw validationError(
      `"reason" must be one of: ${reasons.map((name) => `"${name}"`).join(', ')}`,
    );
  }
  return reason;
}

/** Converts a document number to its stored form, or throws when it is invalid. */
export function parseDocumentNumber(input: string): string {
  return parseCode('Document number', input, MAX_DOCUMENT_NUMBER_LENGTH);
}

/** Returns a document date, or throws when it is invalid or in the future. */
export function parseDocumentDate(input: string): string {
  if (!isCalendarDate(input)) {
    throw validationError('Document date must be a real date as YYYY-MM-DD');
  }
  if (input > today()) {
    throw validationError('Document date must not be in the future');
  }
  return input;
}

/** Converts a note to its stored form, or throws when `reason` does not allow it. */
export function parseNote(input: string, reason: string): string | null {
  const note = input.trim();
  if (note === '' && reason === 'other') {
    throw validationError('The reason "other" requires a note');
  }
  if (note.length > MAX_NOTE_LENGTH) {
    throw validationError(
      `Note must be at most ${MAX_NOTE_LENGTH} characters long`,
    );
  }
  if (hasNonLatinLetter(note)) {
    throw validationError('Letters in a note must be Latin');
  }
  return note === '' ? null : note;
}

function isCalendarDate(text: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) {
    return false;
  }
  // A day that the month does not have moves the date to the next month.
  const date = new Date(`${text}T00:00:00Z`);
  return (
    !Number.isNaN(date.getTime()) && date.toISOString().startsWith(`${text}T`)
  );
}

/** Today's date in the server's local time zone. */
function today(): string {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${now.getFullYear()}-${month}-${day}`;
}
