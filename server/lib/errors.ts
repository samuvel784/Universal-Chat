import type { NextFunction, Request, RequestHandler, Response } from 'express';

/** An error that maps 1:1 to an HTTP response: `{ error, code, details? }`. */
export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly details?: unknown,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

/**
 * Thrown by repositories when the database objects behind a feature do not
 * exist yet (Phase 2 not applied). Always surfaces as HTTP 503.
 */
export class FeatureUnavailableError extends Error {
  constructor(public readonly feature: string) {
    super(`Feature unavailable: ${feature}`);
    this.name = 'FeatureUnavailableError';
  }
}

export const badRequest = (message: string, code = 'BAD_REQUEST', details?: unknown) => new ApiError(400, code, message, details);
export const unauthorized = (message = 'Authentication required', code = 'UNAUTHENTICATED') => new ApiError(401, code, message);
export const forbidden = (message = 'You do not have permission to do that', code = 'FORBIDDEN') => new ApiError(403, code, message);
export const notFound = (message = 'Not found', code = 'NOT_FOUND') => new ApiError(404, code, message);
export const conflict = (message: string, code = 'CONFLICT') => new ApiError(409, code, message);
export const tooMany = (message: string, code = 'RATE_LIMITED') => new ApiError(429, code, message);

type AsyncRoute = (req: Request, res: Response, next: NextFunction) => Promise<unknown> | unknown;

/** Forward rejected promises to the central error handler. */
export function asyncHandler(fn: AsyncRoute): RequestHandler {
  return (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

/** Postgres "undefined_table" / "undefined_column". */
export function isMissingRelation(err: unknown): boolean {
  const code = (err as { code?: string } | null)?.code;
  return code === '42P01' || code === '42703';
}
