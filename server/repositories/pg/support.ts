import type {
  AuditEntry, FeatureState, SupportRepository, TicketCategory, TicketFilter, TicketMessage, TicketPriority, TicketRecord, TicketStatus,
} from '../types.js';
import { OPEN_TICKET_STATUSES } from '../types.js';
import { guarded, iso, isoOrNull, probeQuery, withTransaction, type Db } from './helpers.js';
import { insertAudit } from './moderation.js';

type TicketRow = {
  id: string; reference: string; user_id: string; user_name: string | null; subject: string; category: TicketCategory; description: string;
  priority: TicketPriority; status: TicketStatus; resolution_note: string | null; resolved_at: Date | null; created_at: Date; updated_at: Date;
};
type MessageRow = { id: string; ticket_id: string; author_role: 'user' | 'admin'; body: string; created_at: Date };

const TICKET_SELECT = `
  SELECT t.id, t.reference, t.user_id, u.display_name AS user_name, t.subject, t.category, t.description, t.priority, t.status,
         t.resolution_note, t.resolved_at, t.created_at, t.updated_at
    FROM support_tickets t LEFT JOIN users u ON u.id = t.user_id`;

const toTicket = (r: TicketRow): TicketRecord => ({
  id: r.id, reference: r.reference, userId: r.user_id, userName: r.user_name, subject: r.subject, category: r.category, description: r.description,
  priority: r.priority, status: r.status, resolutionNote: r.resolution_note, resolvedAt: isoOrNull(r.resolved_at), createdAt: iso(r.created_at), updatedAt: iso(r.updated_at),
});
const toMessage = (r: MessageRow): TicketMessage => ({ id: r.id, ticketId: r.ticket_id, authorRole: r.author_role, body: r.body, createdAt: iso(r.created_at) });

/** Tables `support_tickets` and `support_ticket_messages` (Phase 2). */
export class PgSupportRepository implements SupportRepository {
  constructor(private readonly pool: Db) {}

  probe(): Promise<FeatureState> {
    return probeQuery(this.pool, 'SELECT id, reference, user_id, subject, category, description, priority, status, resolution_note, resolved_at, created_at, updated_at FROM support_tickets LIMIT 0')
      .then((s) => (s === 'available' ? probeQuery(this.pool, 'SELECT id, ticket_id, author_role, author_id, body, created_at FROM support_ticket_messages LIMIT 0') : s));
  }

  createTicket(input: { reference: string; userId: string; subject: string; category: TicketCategory; description: string; priority: TicketPriority }): Promise<TicketRecord> {
    return guarded('support', async () => {
      const ins = await this.pool.query<{ id: string }>(
        `INSERT INTO support_tickets (reference, user_id, subject, category, description, priority)
         VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
        [input.reference, input.userId, input.subject, input.category, input.description, input.priority],
      );
      const { rows } = await this.pool.query<TicketRow>(`${TICKET_SELECT} WHERE t.id = $1`, [ins.rows[0].id]);
      return toTicket(rows[0]);
    });
  }

  countOpenForUser(userId: string): Promise<number> {
    return guarded('support', async () => {
      const { rows } = await this.pool.query<{ n: string }>('SELECT COUNT(*) AS n FROM support_tickets WHERE user_id = $1 AND status = ANY($2::text[])', [userId, OPEN_TICKET_STATUSES]);
      return Number(rows[0].n);
    });
  }

  listForUser(userId: string, limit: number): Promise<TicketRecord[]> {
    return guarded('support', async () => {
      const { rows } = await this.pool.query<TicketRow>(`${TICKET_SELECT} WHERE t.user_id = $1 ORDER BY t.updated_at DESC, t.id DESC LIMIT $2`, [userId, limit]);
      return rows.map(toTicket);
    });
  }

  private async loadThread(where: string, params: unknown[]): Promise<{ ticket: TicketRecord; messages: TicketMessage[] } | null> {
    const t = await this.pool.query<TicketRow>(`${TICKET_SELECT} WHERE ${where}`, params);
    if (!t.rows[0]) return null;
    const m = await this.pool.query<MessageRow>('SELECT id, ticket_id, author_role, body, created_at FROM support_ticket_messages WHERE ticket_id = $1 ORDER BY created_at ASC, id ASC', [t.rows[0].id]);
    return { ticket: toTicket(t.rows[0]), messages: m.rows.map(toMessage) };
  }

  getForUser(ticketId: string, userId: string) {
    return guarded('support', () => this.loadThread('t.id = $1 AND t.user_id = $2', [ticketId, userId]));
  }

  addUserMessage(ticketId: string, userId: string, body: string): Promise<TicketMessage | null> {
    return guarded('support', () => withTransaction(this.pool, async (client) => {
      const { rows } = await client.query<MessageRow>(
        `INSERT INTO support_ticket_messages (ticket_id, author_role, author_id, body)
         SELECT t.id, 'user', $2, $3 FROM support_tickets t
          WHERE t.id = $1 AND t.user_id = $2 AND t.status = ANY($4::text[])
         RETURNING id, ticket_id, author_role, body, created_at`,
        [ticketId, userId, body, OPEN_TICKET_STATUSES],
      );
      if (!rows[0]) return null;
      await client.query('UPDATE support_tickets SET updated_at = NOW() WHERE id = $1', [ticketId]);
      return toMessage(rows[0]);
    }));
  }

  countUserMessages(ticketId: string): Promise<number> {
    return guarded('support', async () => {
      const { rows } = await this.pool.query<{ n: string }>("SELECT COUNT(*) AS n FROM support_ticket_messages WHERE ticket_id = $1 AND author_role = 'user'", [ticketId]);
      return Number(rows[0].n);
    });
  }

  adminList(filter: TicketFilter): Promise<TicketRecord[]> {
    return guarded('support', async () => {
      const params: unknown[] = [];
      const where: string[] = [];
      if (filter.status) { params.push(filter.status); where.push(`t.status = $${params.length}`); }
      if (filter.priority) { params.push(filter.priority); where.push(`t.priority = $${params.length}`); }
      if (filter.category) { params.push(filter.category); where.push(`t.category = $${params.length}`); }
      if (filter.before) { params.push(filter.before.updatedAt, filter.before.id); where.push(`(t.updated_at, t.id) < ($${params.length - 1}::timestamptz, $${params.length}::uuid)`); }
      params.push(filter.limit);
      const { rows } = await this.pool.query<TicketRow>(
        `${TICKET_SELECT} ${where.length ? `WHERE ${where.join(' AND ')}` : ''} ORDER BY t.updated_at DESC, t.id DESC LIMIT $${params.length}`,
        params,
      );
      return rows.map(toTicket);
    });
  }

  adminGet(ticketId: string) {
    return guarded('support', () => this.loadThread('t.id = $1', [ticketId]));
  }

  adminReply(ticketId: string, adminId: string, body: string, nextStatus: TicketStatus | null, audit: AuditEntry): Promise<TicketMessage | null> {
    return guarded('support', () => withTransaction(this.pool, async (client) => {
      const exists = await client.query('SELECT 1 FROM support_tickets WHERE id = $1 FOR UPDATE', [ticketId]);
      if (exists.rows.length === 0) return null;
      const { rows } = await client.query<MessageRow>(
        `INSERT INTO support_ticket_messages (ticket_id, author_role, author_id, body)
         VALUES ($1, 'admin', $2, $3) RETURNING id, ticket_id, author_role, body, created_at`,
        [ticketId, adminId, body],
      );
      await client.query(
        `UPDATE support_tickets
            SET status = COALESCE($2, status), updated_at = NOW(),
                resolved_at = CASE WHEN $2 = 'resolved' THEN NOW() ELSE resolved_at END
          WHERE id = $1`,
        [ticketId, nextStatus],
      );
      await insertAudit(client, audit);
      return toMessage(rows[0]);
    }));
  }

  adminUpdate(ticketId: string, patch: { status?: TicketStatus; priority?: TicketPriority; resolutionNote?: string | null }, audit: AuditEntry): Promise<TicketRecord | null> {
    return guarded('support', () => withTransaction(this.pool, async (client) => {
      const upd = await client.query(
        `UPDATE support_tickets
            SET status = COALESCE($2, status),
                priority = COALESCE($3, priority),
                resolution_note = CASE WHEN $4::boolean THEN $5 ELSE resolution_note END,
                resolved_at = CASE WHEN $2 = 'resolved' THEN NOW() WHEN $2 IN ('pending','under_review','in_progress') THEN NULL ELSE resolved_at END,
                updated_at = NOW()
          WHERE id = $1`,
        [ticketId, patch.status ?? null, patch.priority ?? null, patch.resolutionNote !== undefined, patch.resolutionNote ?? null],
      );
      if ((upd.rowCount ?? 0) === 0) return null;
      await insertAudit(client, audit);
      const { rows } = await client.query<TicketRow>(`${TICKET_SELECT} WHERE t.id = $1`, [ticketId]);
      return toTicket(rows[0]);
    }));
  }

  countOpen(): Promise<number> {
    return guarded('support', async () => {
      const { rows } = await this.pool.query<{ n: string }>('SELECT COUNT(*) AS n FROM support_tickets WHERE status = ANY($1::text[])', [OPEN_TICKET_STATUSES]);
      return Number(rows[0].n);
    });
  }
}
