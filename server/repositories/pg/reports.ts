import type { FeatureState, ReportCategory, ReportEvidence, ReportFilter, ReportRecord, ReportRepository, ReportStatus, AuditEntry } from '../types.js';
import { guarded, iso, isoOrNull, probeQuery, withTransaction, type Db } from './helpers.js';
import { insertAudit } from './moderation.js';

type Row = {
  id: string; reporter_id: string; reporter_name: string | null; reported_user_id: string; reported_name: string | null;
  category: ReportCategory; details: string | null; message_ref: string | null; evidence: ReportEvidence | null;
  status: ReportStatus; decision: string | null; reviewed_by: string | null; reviewed_at: Date | null; created_at: Date; updated_at: Date;
};

const SELECT = `
  SELECT r.id, r.reporter_id, ru.display_name AS reporter_name, r.reported_user_id, tu.display_name AS reported_name,
         r.category, r.details, r.message_ref, r.evidence, r.status, r.decision, r.reviewed_by, r.reviewed_at, r.created_at, r.updated_at
    FROM user_reports r
    LEFT JOIN users ru ON ru.id = r.reporter_id
    LEFT JOIN users tu ON tu.id = r.reported_user_id`;

const toRecord = (r: Row): ReportRecord => ({
  id: r.id, reporterId: r.reporter_id, reporterName: r.reporter_name, reportedUserId: r.reported_user_id, reportedName: r.reported_name,
  category: r.category, details: r.details, messageRef: r.message_ref, evidence: r.evidence, status: r.status, decision: r.decision,
  reviewedBy: r.reviewed_by, reviewedAt: isoOrNull(r.reviewed_at), createdAt: iso(r.created_at), updatedAt: iso(r.updated_at),
});

/**
 * Table `user_reports` (Phase 2). Reports carry their own evidence snapshot and
 * hold NO foreign key to `messages`, so the daily message reset cannot delete them.
 */
export class PgReportRepository implements ReportRepository {
  constructor(private readonly pool: Db) {}

  probe(): Promise<FeatureState> {
    return probeQuery(this.pool, 'SELECT id, reporter_id, reported_user_id, category, details, message_ref, evidence, status, decision, reviewed_by, reviewed_at, created_at, updated_at FROM user_reports LIMIT 0');
  }

  create(input: { reporterId: string; reportedUserId: string; category: ReportCategory; details: string | null; messageRef: string | null; evidence: ReportEvidence | null }): Promise<ReportRecord> {
    return guarded('reports', async () => {
      const ins = await this.pool.query<{ id: string }>(
        `INSERT INTO user_reports (reporter_id, reported_user_id, category, details, message_ref, evidence)
         VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
        [input.reporterId, input.reportedUserId, input.category, input.details, input.messageRef, input.evidence ? JSON.stringify(input.evidence) : null],
      );
      const { rows } = await this.pool.query<Row>(`${SELECT} WHERE r.id = $1`, [ins.rows[0].id]);
      return toRecord(rows[0]);
    });
  }

  hasActiveDuplicate(reporterId: string, reportedUserId: string, messageRef: string | null): Promise<boolean> {
    return guarded('reports', async () => {
      const { rows } = await this.pool.query(
        `SELECT 1 FROM user_reports
          WHERE reporter_id = $1 AND reported_user_id = $2 AND status IN ('submitted','under_review')
            AND (($3::uuid IS NULL AND message_ref IS NULL) OR message_ref = $3::uuid)
          LIMIT 1`,
        [reporterId, reportedUserId, messageRef],
      );
      return rows.length > 0;
    });
  }

  countSince(reporterId: string, sinceIso: string): Promise<number> {
    return guarded('reports', async () => {
      const { rows } = await this.pool.query<{ n: string }>('SELECT COUNT(*) AS n FROM user_reports WHERE reporter_id = $1 AND created_at >= $2', [reporterId, sinceIso]);
      return Number(rows[0].n);
    });
  }

  listByReporter(reporterId: string, limit: number): Promise<ReportRecord[]> {
    return guarded('reports', async () => {
      const { rows } = await this.pool.query<Row>(`${SELECT} WHERE r.reporter_id = $1 ORDER BY r.created_at DESC, r.id DESC LIMIT $2`, [reporterId, limit]);
      return rows.map(toRecord);
    });
  }

  adminList(filter: ReportFilter): Promise<ReportRecord[]> {
    return guarded('reports', async () => {
      const params: unknown[] = [];
      const where: string[] = [];
      if (filter.status) { params.push(filter.status); where.push(`r.status = $${params.length}`); }
      if (filter.category) { params.push(filter.category); where.push(`r.category = $${params.length}`); }
      if (filter.reportedUserId) { params.push(filter.reportedUserId); where.push(`r.reported_user_id = $${params.length}`); }
      if (filter.before) { params.push(filter.before.createdAt, filter.before.id); where.push(`(r.created_at, r.id) < ($${params.length - 1}::timestamptz, $${params.length}::uuid)`); }
      params.push(filter.limit);
      const { rows } = await this.pool.query<Row>(
        `${SELECT} ${where.length ? `WHERE ${where.join(' AND ')}` : ''} ORDER BY r.created_at DESC, r.id DESC LIMIT $${params.length}`,
        params,
      );
      return rows.map(toRecord);
    });
  }

  adminGet(id: string): Promise<ReportRecord | null> {
    return guarded('reports', async () => {
      const { rows } = await this.pool.query<Row>(`${SELECT} WHERE r.id = $1`, [id]);
      return rows[0] ? toRecord(rows[0]) : null;
    });
  }

  adminUpdate(id: string, patch: { status?: ReportStatus; decision?: string | null; reviewedBy: string }, audit: AuditEntry): Promise<ReportRecord | null> {
    return guarded('reports', () => withTransaction(this.pool, async (client) => {
      const upd = await client.query(
        `UPDATE user_reports
            SET status = COALESCE($2, status),
                decision = CASE WHEN $3::boolean THEN $4 ELSE decision END,
                reviewed_by = $5, reviewed_at = NOW(), updated_at = NOW()
          WHERE id = $1`,
        [id, patch.status ?? null, patch.decision !== undefined, patch.decision ?? null, patch.reviewedBy],
      );
      if ((upd.rowCount ?? 0) === 0) return null;
      await insertAudit(client, audit);
      const { rows } = await client.query<Row>(`${SELECT} WHERE r.id = $1`, [id]);
      return toRecord(rows[0]);
    }));
  }

  countByStatus(status: ReportStatus): Promise<number> {
    return guarded('reports', async () => {
      const { rows } = await this.pool.query<{ n: string }>('SELECT COUNT(*) AS n FROM user_reports WHERE status = $1', [status]);
      return Number(rows[0].n);
    });
  }
}
