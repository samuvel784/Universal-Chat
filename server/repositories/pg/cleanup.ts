import type { CleanupStatus, CleanupStatusRepository, FeatureState } from '../types.js';
import { isMissingRelation } from '../../lib/errors.js';
import { iso, probeQuery, type Db } from './helpers.js';

/**
 * Reads the single-row `chat_reset_state` table that the Phase 2 scheduled job
 * updates. This code never deletes messages and never writes this table.
 */
export class PgCleanupStatusRepository implements CleanupStatusRepository {
  constructor(private readonly pool: Db) {}

  probe(): Promise<FeatureState> {
    return probeQuery(this.pool, 'SELECT reset_version, last_reset_at FROM chat_reset_state LIMIT 0');
  }

  async getStatus(): Promise<CleanupStatus> {
    try {
      const { rows } = await this.pool.query<{ reset_version: string; last_reset_at: Date | null }>(
        'SELECT reset_version, last_reset_at FROM chat_reset_state WHERE id = 1',
      );
      const row = rows[0];
      if (!row || !row.last_reset_at) return { integrated: false, resetVersion: null, lastResetAt: null };
      return { integrated: true, resetVersion: String(row.reset_version), lastResetAt: iso(row.last_reset_at) };
    } catch (err) {
      if (isMissingRelation(err)) return { integrated: false, resetVersion: null, lastResetAt: null };
      throw err;
    }
  }
}
