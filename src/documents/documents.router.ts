import { type RequestHandler, Router } from 'express';
import { currentSession } from '../auth/require-session.ts';
import type { Database } from '../db/database.ts';
import { validationError } from '../errors.ts';
import { parseFields, parseString } from '../json-body.ts';
import { parseId } from '../path-id.ts';
import { parseQuantity } from '../products/quantity.ts';
import { cancelDocument } from './cancel-document.ts';
import { getDocument } from './document.ts';
import {
  parseDocumentDate,
  parseDocumentNumber,
  parseNote,
  parseReason,
  REASONS,
} from './document-fields.ts';
import {
  type NewDocument,
  type NewLine,
  recordDocument,
} from './record-document.ts';

const MAX_LINES = 200;

export function createDocumentsRouter(db: Database): Router {
  const router = Router();

  router.post('/receipts', recordHandler(db, 'receipt'));
  router.post('/issues', recordHandler(db, 'issue'));

  router.get('/documents/:id', (req, res) => {
    res.json(getDocument(db, parseId('Document', req.params.id)));
  });

  router.post('/documents/:id/cancellation', (req, res) => {
    const id = parseId('Document', req.params.id);
    res.json(cancelDocument(db, id, currentSession(res).employee.id));
  });

  return router;
}

function recordHandler(
  db: Database,
  kind: NewDocument['kind'],
): RequestHandler {
  return (req, res) => {
    const { document, created } = recordDocument(db, {
      ...parseNewDocument(kind, req.body),
      idempotencyKey: parseIdempotencyKey(req.get('Idempotency-Key')),
      recordedBy: currentSession(res).employee.id,
    });
    res.status(created ? 201 : 200).json(document);
  };
}

function parseNewDocument(
  kind: NewDocument['kind'],
  body: unknown,
): Omit<NewDocument, 'idempotencyKey' | 'recordedBy'> {
  const fields = parseFields(body, [
    'reason',
    'documentNumber',
    'documentDate',
    'note',
    'lines',
    'confirmDuplicate',
  ]);
  const reason = parseReason(REASONS[kind], fields.reason);
  return {
    kind,
    reason,
    ...parsePaper(kind, fields.documentNumber, fields.documentDate),
    note: parseNote(
      fields.note === undefined ? '' : parseString('note', fields.note),
      reason,
    ),
    lines: parseLines(fields.lines),
    confirmDuplicate: parseConfirmDuplicate(fields.confirmDuplicate),
  };
}

/** Only an issue can be recorded without a paper that confirms it. */
function parsePaper(
  kind: NewDocument['kind'],
  documentNumber: unknown,
  documentDate: unknown,
): Pick<NewDocument, 'documentNumber' | 'documentDate'> {
  if (
    kind === 'issue' &&
    documentNumber === undefined &&
    documentDate === undefined
  ) {
    return { documentNumber: null, documentDate: null };
  }
  return {
    documentNumber: parseDocumentNumber(
      parseString('documentNumber', documentNumber),
    ),
    documentDate: parseDocumentDate(parseString('documentDate', documentDate)),
  };
}

function parseConfirmDuplicate(value: unknown): boolean {
  if (value !== undefined && typeof value !== 'boolean') {
    throw validationError('"confirmDuplicate" must be a boolean');
  }
  return value === true;
}

function parseIdempotencyKey(value: string | undefined): string {
  if (
    value === undefined ||
    !/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value)
  ) {
    throw validationError('The "Idempotency-Key" header must be a UUID');
  }
  return value.toLowerCase();
}

function parseLines(value: unknown): NewLine[] {
  if (!Array.isArray(value) || value.length < 1 || value.length > MAX_LINES) {
    throw validationError(
      `"lines" must be an array of 1 to ${MAX_LINES} lines`,
    );
  }
  const lines = value.map(parseLine);
  if (new Set(lines.map((line) => line.productId)).size < lines.length) {
    throw validationError('A product can be in only one line of a document');
  }
  return lines;
}

function parseLine(value: unknown): NewLine {
  const { productId, quantity } = parseFields(
    value,
    ['productId', 'quantity'],
    'A line',
  );
  if (!Number.isSafeInteger(productId) || Number(productId) < 1) {
    throw validationError('"productId" must be a positive integer');
  }
  return {
    productId: Number(productId),
    quantity: parseQuantity(quantity),
  };
}
