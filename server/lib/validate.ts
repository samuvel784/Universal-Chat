import { badRequest } from './errors.js';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
// C0/C1 control chars (keeps \t \n \r handled separately) and bidi override/isolate characters.
// eslint-disable-next-line no-control-regex
const CONTROL_RE = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F\u202A-\u202E\u2066-\u2069]/g;

export function isUuid(value: unknown): value is string {
  return typeof value === 'string' && UUID_RE.test(value);
}

export function bodyObject(body: unknown): Record<string, unknown> {
  if (body === null || typeof body !== 'object' || Array.isArray(body)) {
    throw badRequest('Request body must be a JSON object', 'INVALID_BODY');
  }
  return body as Record<string, unknown>;
}

export function reqUuid(value: unknown, field: string): string {
  if (!isUuid(value)) throw badRequest(`${field} must be a valid id`, 'VALIDATION_ERROR', { field });
  return value.toLowerCase();
}

interface StringOpts {
  min?: number;
  max: number;
  /** Allow line breaks (descriptions, replies). Single-line by default. */
  multiline?: boolean;
}

function clean(raw: string, multiline: boolean): string {
  let s = raw.replace(CONTROL_RE, '');
  s = multiline ? s.replace(/\r\n?/g, '\n') : s.replace(/[\r\n\t]+/g, ' ');
  return s.trim();
}

export function reqString(value: unknown, field: string, opts: StringOpts): string {
  if (typeof value !== 'string') throw badRequest(`${field} is required`, 'VALIDATION_ERROR', { field });
  const s = clean(value, !!opts.multiline);
  const min = opts.min ?? 1;
  if (s.length < min) throw badRequest(`${field} must be at least ${min} character${min === 1 ? '' : 's'}`, 'VALIDATION_ERROR', { field });
  if (s.length > opts.max) throw badRequest(`${field} must be at most ${opts.max} characters`, 'VALIDATION_ERROR', { field });
  return s;
}

export function optString(value: unknown, field: string, opts: StringOpts): string | null {
  if (value === undefined || value === null || value === '') return null;
  if (typeof value !== 'string') throw badRequest(`${field} must be text`, 'VALIDATION_ERROR', { field });
  const s = clean(value, !!opts.multiline);
  if (s.length === 0) return null;
  if (s.length > opts.max) throw badRequest(`${field} must be at most ${opts.max} characters`, 'VALIDATION_ERROR', { field });
  return s;
}

export function oneOf<T extends string>(value: unknown, field: string, allowed: readonly T[]): T {
  if (typeof value !== 'string' || !(allowed as readonly string[]).includes(value)) {
    throw badRequest(`${field} must be one of: ${allowed.join(', ')}`, 'VALIDATION_ERROR', { field });
  }
  return value as T;
}

export function optOneOf<T extends string>(value: unknown, field: string, allowed: readonly T[]): T | undefined {
  if (value === undefined || value === null || value === '') return undefined;
  return oneOf(value, field, allowed);
}

export function intParam(value: unknown, field: string, opts: { def: number; min: number; max: number }): number {
  if (value === undefined || value === null || value === '') return opts.def;
  const n = Number(value);
  if (!Number.isInteger(n) || n < opts.min || n > opts.max) {
    throw badRequest(`${field} must be an integer between ${opts.min} and ${opts.max}`, 'VALIDATION_ERROR', { field });
  }
  return n;
}

/** Opaque cursor = base64url(JSON). Keeps clients from depending on its shape. */
export function encodeCursor(payload: Record<string, string | number>): string {
  return Buffer.from(JSON.stringify(payload)).toString('base64url');
}

export function decodeCursor(raw: unknown): Record<string, string | number> | null {
  if (typeof raw !== 'string' || raw.length === 0 || raw.length > 300) return null;
  try {
    const parsed = JSON.parse(Buffer.from(raw, 'base64url').toString('utf8'));
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}
