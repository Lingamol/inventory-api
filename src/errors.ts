import type { ErrorRequestHandler, RequestHandler } from 'express';

/** An error that the client is told about. */
export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly headers: Record<string, string>;

  constructor(
    status: number,
    code: string,
    message: string,
    headers: Record<string, string> = {},
  ) {
    super(message);
    this.status = status;
    this.code = code;
    this.headers = headers;
  }
}

export function validationError(message: string): ApiError {
  return new ApiError(400, 'VALIDATION_ERROR', message);
}

export const notFoundHandler: RequestHandler = (_req, res) => {
  res
    .status(404)
    .json({ error: { code: 'NOT_FOUND', message: 'Route not found' } });
};

export const errorHandler: ErrorRequestHandler = (cause, _req, res, next) => {
  const error = isMalformedPath(cause)
    ? validationError('Malformed URL path')
    : cause;
  if (error instanceof ApiError && !res.headersSent) {
    res
      .status(error.status)
      .set(error.headers)
      .json({ error: { code: error.code, message: error.message } });
    return;
  }
  console.error('Unhandled request error:', error);
  if (res.headersSent) {
    next(error);
    return;
  }
  res.status(500).json({
    error: { code: 'INTERNAL_ERROR', message: 'Internal server error' },
  });
};

/** Express throws this when it cannot decode a path parameter, such as "%zz". */
function isMalformedPath(error: unknown): boolean {
  return (
    error instanceof URIError && (error as { status?: unknown }).status === 400
  );
}
