import type { ErrorCode } from './types';

export class ParseError extends Error {
  readonly code: ErrorCode;
  readonly retryAfter?: number;
  readonly details?: unknown;

  constructor(
    code: ErrorCode,
    message: string,
    options: { retryAfter?: number; details?: unknown } = {}
  ) {
    super(message);
    this.name = 'ParseError';
    this.code = code;
    this.retryAfter = options.retryAfter;
    this.details = options.details;
  }
}

export function isParseError(e: unknown): e is ParseError {
  return e instanceof ParseError;
}

export const HTTP_STATUS: Record<ErrorCode, number> = {
  BAD_REQUEST: 400,
  UNSUPPORTED: 400,
  NOT_FOUND: 404,
  PRIVATE: 403,
  RISK_CONTROL: 429,
  UPSTREAM_ERROR: 502,
};
