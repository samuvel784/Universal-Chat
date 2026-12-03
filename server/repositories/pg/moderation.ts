import type { PoolClient } from 'pg';
import type { AuditEntry, FeatureState, ModerationAction, ModerationRepository, Suspension } from '../types.js';
import { guarded, iso, isoOrNull, probeQuery, withTransaction, type Db } from './helpers.js';

/** Appends one row to the append-only `moderation_actions` audit table inside the caller's transaction. */
export async function insertAudit(client: PoolClient, entry: AuditEntry): Promise<void> {
  await client.query(
    `INSERT INTO moderation_actions (action_type, admin_id, target_user_id, reason, reference, metadata)
     VALUES ($1, $2, $3, $4, $5, $6)`,
    [entry.actionType, entry.adminId, entry.targetUserId, entry.reason, entry.reference, entry.metadata ? JSON.stringify(entry.metadata) : null],
  );
}

type ActionRow = {
  id: string; action_type: ModerationAction['actionType']; admin_id: string; admin_name: string | null;
  target_user_id: string | null; target_name: string | null; reason: string; reference: string | null; created_at: Date;
};
const toAction = (r: ActionRow): ModerationAction => ({
  id: r.id, actionType: r.action_type, adminId: r.admin_id, adminName: r.admin_name,
  targetUserId: r.target_user_id, targetName: r.target_name, reason: r.reason, reference: r.reference, createdAt: iso(r.created_at),
});

const ACTION_SELECT = `
  SELECT a.id, a.action_type, a.admin_id, au.display_name AS admin_name, a.target_user_id, tu.display_name AS target_name,
         a.reason, a.reference, a.created_at
    FROM moderation_actions a
    LEFT JOIN users au ON au.id = a.admin_id
    LEFT JOIN users tu ON tu.id = a.target_user_id`;

type SuspensionRow = { id: string; user_id: string; reason: string; suspended_at: Date; until: Date | null };
const toSuspension = (r: SuspensionRow): Suspension => ({ id: r.id, userId: r.user_id, reason: r.reason, suspendedAt: iso(r.suspended_at), until: isoOrNull(r.until) });

/** Tables `account_suspensions` and `moderation_actions` (Phase 2). */
export class PgModerationRepository implements ModerationRepository {
  constructor(private readonly pool: Db) {}

  probe(): Promise<FeatureState> {
    return probeQuery(this.pool, 'SELECT id, user_id, reason, suspended_at, until, ended_at FROM account_suspensions LIMIT 0')
      .then((s) => (s === 'available' ? probeQuery(this.pool, 'SELECT id, action_type, admin_id, target_user_id, reason, reference, metadata, created_at FROM moderation_actions LIMIT 0') : s));
  }

  getActiveSuspension(userId: string): Promise<Suspension | null> {
    return guarded('moderation', async () => {
      const { rows } = await this.pool.query<SuspensionRow>(
        `SELECT id, user_id, reason, suspended_at, until FROM account_suspensions
          WHERE user_id = $1 AND ended_at IS NULL AND (until IS NULL OR until > NOW())
          ORDER BY suspended_at DESC LIMIT 1`,
        [userId],
      );
      return rows[0] ? toSuspension(rows[0]) : null;
    });
  }

  suspend(input: { userId: string; adminId: string; reason: string; until: string | null; reference: string | null }): Promise<Suspension> {
    return guarded('moderation', () => withTransaction(this.pool, async (client) => {
      const { rows } = await client.query<SuspensionRow>(
        `INSERT INTO account_suspensions (user_id, reason, until, created_by)
         VALUES ($1, $2, $3, $4) RETURNING id, user_id, reason, suspended_at, until`,
        [input.userId, input.reason, input.until, input.adminId],
      );
      await insertAudit(client, {
        actionType: 'suspend_account', adminId: input.adminId, targetUserId: input.userId,
        reason: input.reason, reference: input.reference, metadata: { until: input.until },
      });
      return toSuspension(rows[0]);
    }));
  }

  reinstate(input: { userId: string; adminId: string; reason: string }): Promise<boolean> {
    return guarded('moderation', () => withTransaction(this.pool, async (client) => {
      const r = await client.query(
        'UPDATE account_suspensions SET ended_at = NOW(), ended_by = $2 WHERE user_id = $1 AND ended_at IS NULL',
        [input.userId, input.adminId],
      );
      if ((r.rowCount ?? 0) === 0) return false;
      await insertAudit(client, { actionType: 'reinstate_account', adminId: input.adminId, targetUserId: input.userId, reason: input.reason, reference: null });
      return true;
    }));
  }

  countActiveSuspensions(): Promise<number> {
    return guarded('moderation', async () => {
      const { rows } = await this.pool.query<{ n: string }>(
        'SELECT COUNT(DISTINCT user_id) AS n FROM account_suspensions WHERE ended_at IS NULL AND (until IS NULL OR until > NOW())',
      );
      return Number(rows[0].n);
    });
  }

  listActions(filter: { targetUserId?: string; limit: number; before?: { createdAt: string; id: string } }): Promise<ModerationAction[]> {
    return guarded('moderation', async () => {
      const params: unknown[] = [];
      const where: string[] = [];
      if (filter.targetUserId) { params.push(filter.targetUserId); where.push(`a.target_user_id = $${params.length}`); }
      if (filter.before) { params.push(filter.before.createdAt, filter.before.id); where.push(`(a.created_at, a.id) < ($${params.length - 1}::timestamptz, $${params.length}::uuid)`); }
      params.push(filter.limit);
      const { rows } = await this.pool.query<ActionRow>(
        `${ACTION_SELECT} ${where.length ? `WHERE ${where.join(' AND ')}` : ''} ORDER BY a.created_at DESC, a.id DESC LIMIT $${params.length}`,
        params,
      );
      return rows.map(toAction);
    });
  }

  listForTarget(userId: string, limit: number): Promise<ModerationAction[]> {
    return this.listActions({ targetUserId: userId, limit });
  }
}
