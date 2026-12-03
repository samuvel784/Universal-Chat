import type { BlockPair, FeatureState, RelationshipEntry, RelationshipRepository } from '../types.js';
import { guarded, iso, probeQuery, type Db } from './helpers.js';

type Row = { id: string; display_name: string; avatar_url: string | null; unique_id: number | null; created_at: Date };
const toEntry = (r: Row): RelationshipEntry => ({ id: r.id, displayName: r.display_name, avatarUrl: r.avatar_url ?? '', uniqueId: r.unique_id, createdAt: iso(r.created_at) });

/**
 * Needs tables `user_blocks` and `user_mutes` (Phase 2). Writes and reads both
 * throw FeatureUnavailableError until they exist; callers decide whether "no table"
 * can be treated as "no relationships" (see RelationshipGuard).
 */
export class PgRelationshipRepository implements RelationshipRepository {
  constructor(private readonly pool: Db) {}

  probe(): Promise<FeatureState> {
    return probeQuery(this.pool, 'SELECT blocker_id, blocked_id, created_at FROM user_blocks LIMIT 0')
      .then(async (blocks) => (blocks === 'available' ? probeQuery(this.pool, 'SELECT muter_id, muted_id, created_at FROM user_mutes LIMIT 0') : blocks));
  }

  addBlock(blockerId: string, blockedId: string) {
    return guarded('blocks', async () => {
      const r = await this.pool.query('INSERT INTO user_blocks (blocker_id, blocked_id) VALUES ($1, $2) ON CONFLICT DO NOTHING', [blockerId, blockedId]);
      return { created: (r.rowCount ?? 0) > 0 };
    });
  }

  removeBlock(blockerId: string, blockedId: string) {
    return guarded('blocks', async () => {
      const r = await this.pool.query('DELETE FROM user_blocks WHERE blocker_id = $1 AND blocked_id = $2', [blockerId, blockedId]);
      return (r.rowCount ?? 0) > 0;
    });
  }

  listBlocks(blockerId: string) {
    return guarded('blocks', async () => {
      const { rows } = await this.pool.query<Row>(
        `SELECT u.id, u.display_name, u.avatar_url, u.unique_id, b.created_at
           FROM user_blocks b JOIN users u ON u.id = b.blocked_id
          WHERE b.blocker_id = $1 ORDER BY b.created_at DESC`,
        [blockerId],
      );
      return rows.map(toEntry);
    });
  }

  countBlocks(blockerId: string) {
    return guarded('blocks', async () => {
      const { rows } = await this.pool.query<{ n: string }>('SELECT COUNT(*) AS n FROM user_blocks WHERE blocker_id = $1', [blockerId]);
      return Number(rows[0].n);
    });
  }

  addMute(muterId: string, mutedId: string) {
    return guarded('mutes', async () => {
      const r = await this.pool.query('INSERT INTO user_mutes (muter_id, muted_id) VALUES ($1, $2) ON CONFLICT DO NOTHING', [muterId, mutedId]);
      return { created: (r.rowCount ?? 0) > 0 };
    });
  }

  removeMute(muterId: string, mutedId: string) {
    return guarded('mutes', async () => {
      const r = await this.pool.query('DELETE FROM user_mutes WHERE muter_id = $1 AND muted_id = $2', [muterId, mutedId]);
      return (r.rowCount ?? 0) > 0;
    });
  }

  listMutes(muterId: string) {
    return guarded('mutes', async () => {
      const { rows } = await this.pool.query<Row>(
        `SELECT u.id, u.display_name, u.avatar_url, u.unique_id, m.created_at
           FROM user_mutes m JOIN users u ON u.id = m.muted_id
          WHERE m.muter_id = $1 ORDER BY m.created_at DESC`,
        [muterId],
      );
      return rows.map(toEntry);
    });
  }

  countMutes(muterId: string) {
    return guarded('mutes', async () => {
      const { rows } = await this.pool.query<{ n: string }>('SELECT COUNT(*) AS n FROM user_mutes WHERE muter_id = $1', [muterId]);
      return Number(rows[0].n);
    });
  }

  blockPair(a: string, b: string): Promise<BlockPair> {
    return guarded('blocks', async () => {
      const { rows } = await this.pool.query<{ blocker_id: string; blocked_id: string }>(
        'SELECT blocker_id, blocked_id FROM user_blocks WHERE (blocker_id = $1 AND blocked_id = $2) OR (blocker_id = $2 AND blocked_id = $1)',
        [a, b],
      );
      return {
        aBlockedB: rows.some((r) => r.blocker_id === a && r.blocked_id === b),
        bBlockedA: rows.some((r) => r.blocker_id === b && r.blocked_id === a),
      };
    });
  }

  blockedIdsFor(userId: string) {
    return guarded('blocks', async () => {
      const { rows } = await this.pool.query<{ blocker_id: string; blocked_id: string }>(
        'SELECT blocker_id, blocked_id FROM user_blocks WHERE blocker_id = $1 OR blocked_id = $1',
        [userId],
      );
      return {
        blockedByMe: rows.filter((r) => r.blocker_id === userId).map((r) => r.blocked_id),
        blockedMe: rows.filter((r) => r.blocked_id === userId).map((r) => r.blocker_id),
      };
    });
  }

  withBlockEitherWay(userId: string, otherIds: string[]) {
    if (otherIds.length === 0) return Promise.resolve([]);
    return guarded('blocks', async () => {
      const { rows } = await this.pool.query<{ other: string }>(
        `SELECT DISTINCT CASE WHEN blocker_id = $1 THEN blocked_id ELSE blocker_id END AS other
           FROM user_blocks
          WHERE (blocker_id = $1 AND blocked_id = ANY($2::uuid[])) OR (blocked_id = $1 AND blocker_id = ANY($2::uuid[]))`,
        [userId, otherIds],
      );
      return rows.map((r) => r.other);
    });
  }

  recipientsWhoMuted(senderId: string, recipientIds: string[]) {
    if (recipientIds.length === 0) return Promise.resolve([]);
    return guarded('mutes', async () => {
      const { rows } = await this.pool.query<{ muter_id: string }>(
        'SELECT muter_id FROM user_mutes WHERE muted_id = $1 AND muter_id = ANY($2::uuid[])',
        [senderId, recipientIds],
      );
      return rows.map((r) => r.muter_id);
    });
  }

  isMuted(muterId: string, mutedId: string) {
    return guarded('mutes', async () => {
      const { rows } = await this.pool.query('SELECT 1 FROM user_mutes WHERE muter_id = $1 AND muted_id = $2', [muterId, mutedId]);
      return rows.length > 0;
    });
  }
}
