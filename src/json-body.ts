import express, { type RequestHandler } from 'express';
import { ApiError } from './errors.ts';

const parseJson = express.json();

/** Parses a JSON body and reports the client's mistakes as client errors. */
export const jsonBody: RequestHandler = (req, res, next) => {
  parseJson(req, res, (error?: unknown) => {
    next(error === undefined ? undefined : toClientError(error));
  });
};

function toClientError(error: unknown): unknown {
  const status = (error as { status?: unknown }).status;
  if (status === 413) {
    return new ApiError(413, 'PAYLOAD_TOO_LARGE', 'Request body is too large');
  }
  // Includes 415, for an unsupported charset or compression.
  if (typeof status === 'number' && status >= 400 && status < 500) {
    return new ApiError(
      400,
      'VALIDATION_ERROR',
      'Request body must be valid JSON',
    );
  }
  return error;
}
