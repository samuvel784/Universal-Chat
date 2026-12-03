import type { Pool, PoolClient } from 'pg';
import { FeatureUnavailableError, isMissingRelation } from '../../lib/errors.js';
import { logger } from '../../lib/logger.js';
import type { FeatureState } from '../types.js';

export type Db = Pool;

/** Runs `fn`; maps "table/column does not exist" to FeatureUnavailableError. */
export async function guarded<T>(feature: string, fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (err) {
    if (isMissingRelation(err)) {
      logger.warn('feature unavailable: database objects missing', { feature });
      throw new FeatureUnavailableError(feature);
    }
    throw err;
  }
}

/** Probes with a zero-row select so a missing table reports "unavailable" instead of throwing. */
export async function probeQuery(pool: Db, sql: string): Promise<FeatureState> {
  try {
    await pool.query(sql);
    return 'available';
  } catch (err) {
    if (isMissingRelation(err)) return 'unavailable';
    throw err;
  }
}

/** Runs `fn` in a transaction on a dedicated client. */
export async function withTransaction<T>(pool: Db, fn: (client: PoolClient) => Promise<T>): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw err;
  } finally {
    client.release();
  }
}

export const iso = (v: unknown): string => (v instanceof Date ? v.toISOString() : String(v));
export const isoOrNull = (v: unknown): string | null => (v == null ? null : iso(v));

/** Escapes LIKE wildcards in user-supplied search text. */
export function escapeLike(input: string): string {
  return input.replace(/[\\%_]/g, (c) => `\\${c}`);
}
