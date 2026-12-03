import { ApiError, FeatureUnavailableError, badRequest, conflict, notFound } from '../lib/errors.js';
import { bodyObject, decodeCursor, encodeCursor, intParam, optOneOf, optString, reqString, reqUuid } from '../lib/validate.js';
import type {
  AdminDirectory, ModerationAction, ModerationRepository, ReportRepository, ReportStatus, SupportRepository, TicketStatus, UserRepository,
} from '../repositories/types.js';
import { REPORT_CATEGORIES, REPORT_STATUSES, TICKET_CATEGORIES, TICKET_PRIORITIES, TICKET_STATUSES } from '../repositories/types.js';
import type { SystemService } from './system.js';

export type Stat<T = number> = { available: true; value: T } | { available: false; reason: string };

const PENDING_DB = 'Pending database integration (Phase 2).';

async function stat<T>(fn: () => Promise<T>): Promise<Stat<T>> {
  try {
    return { available: true, value: await fn() };
  } catch (err) {
    if (err instanceof FeatureUnavailableError) return { available: false, reason: PENDING_DB };
    throw err;
  }
}

export interface Page<T> { items: T[]; nextCursor: string | null }

function paginate<T>(rows: T[], limit: number, cursorOf: (row: T) => Record<string, string | number>): Page<T> {
  const items = rows.slice(0, limit);
  return { items, nextCursor: rows.length > limit ? encodeCursor(cursorOf(items[items.length - 1])) : null };
}

const DECISION_REQUIRED: readonly ReportStatus[] = ['action_taken', 'resolved', 'closed'];

export class AdminService {
  constructor(
    private readonly users: UserRepository,
    private readonly reports: ReportRepository,
    private readonly support: SupportRepository,
    private readonly moderation: ModerationRepository,
    private readonly admins: AdminDirectory,
    private readonly system: SystemService,
  ) {}

  /* ───── overview: only real, available numbers ───── */
  async overview() {
    const [totalUsers, pendingReports, reportsUnderReview, openTickets, suspendedAccounts, recentActions, cleanup] = await Promise.all([
      stat(() => this.users.countAll()),
      stat(() => this.reports.countByStatus('submitted')),
      stat(() => this.reports.countByStatus('under_review')),
      stat(() => this.support.countOpen()),
      stat(() => this.moderation.countActiveSuspensions()),
      stat(() => this.moderation.listActions({ limit: 10 })),
      this.system.cleanupStatus(),
    ]);
    return {
      totalUsers,
      activeUsers: { available: false, reason: 'Not reliably measurable: the app does not record last-activity times.' } as Stat<number>,
      pendingReports, reportsUnderReview, openTickets, suspendedAccounts, recentActions,
      dailyCleanup: cleanup,
    };
  }

  /* ───── users ───── */
  async searchUsers(rawQuery: unknown) {
    const q = reqString(rawQuery, 'q', { min: 2, max: 60 });
    const accounts = await this.users.searchAccounts(q, 20);
    return Promise.all(accounts.map(async (a) => {
      const suspension = await stat(() => this.moderation.getActiveSuspension(a.id));
      return { ...a, isAdmin: this.admins.isAdminEmail(a.email), suspension: suspension.available ? suspension.value : null, suspensionStatusAvailable: suspension.available };
    }));
  }

  async userDetail(userId: string) {
    const account = await this.users.findAccount(userId);
    if (!account) throw notFound('User not found');
    const [suspension, history, reports] = await Promise.all([
      stat(() => this.moderation.getActiveSuspension(userId)),
      stat(() => this.moderation.listForTarget(userId, 50)),
      stat(() => this.reports.adminList({ reportedUserId: userId, limit: 20 })),
    ]);
    return { account: { ...account, isAdmin: this.admins.isAdminEmail(account.email) }, suspension, history, reportsAgainst: reports };
  }

  private async assertSuspendable(adminId: string, targetId: string) {
    if (adminId === targetId) throw badRequest('You can’t suspend your own account', 'CANNOT_TARGET_SELF');
    const target = await this.users.findAccount(targetId);
    if (!target) throw notFound('User not found');
    if (this.admins.isAdminEmail(target.email)) throw new ApiError(403, 'CANNOT_TARGET_ADMIN', 'Administrator accounts can’t be suspended here.');
    return target;
  }

  async suspend(adminId: string, targetId: string, rawBody: unknown) {
    const body = bodyObject(rawBody);
    const reason = reqString(body.reason, 'reason', { min: 5, max: 500, multiline: true });
    const reference = optString(body.reference, 'reference', { max: 100 });
    const hours = body.durationHours == null ? null : intParam(body.durationHours, 'durationHours', { def: 24, min: 1, max: 24 * 365 });
    await this.assertSuspendable(adminId, targetId);
    if (await this.moderation.getActiveSuspension(targetId)) throw conflict('This account is already suspended.', 'ALREADY_SUSPENDED');
    const until = hours === null ? null : new Date(Date.now() + hours * 3600_000).toISOString();
    return this.moderation.suspend({ userId: targetId, adminId, reason, until, reference });
  }

  async reinstate(adminId: string, targetId: string, rawBody: unknown) {
    const reason = reqString(bodyObject(rawBody).reason, 'reason', { min: 5, max: 500, multiline: true });
    if (!(await this.users.findAccount(targetId))) throw notFound('User not found');
    const ok = await this.moderation.reinstate({ userId: targetId, adminId, reason });
    if (!ok) throw conflict('This account is not suspended.', 'NOT_SUSPENDED');
    return { reinstated: true };
  }

  /* ───── reports ───── */
  async listReports(query: Record<string, unknown>): Promise<Page<Awaited<ReturnType<ReportRepository['adminList']>>[number]>> {
    const limit = intParam(query.limit, 'limit', { def: 25, min: 1, max: 100 });
    const cursor = decodeCursor(query.cursor);
    const rows = await this.reports.adminList({
      status: optOneOf(query.status, 'status', REPORT_STATUSES),
      category: optOneOf(query.category, 'category', REPORT_CATEGORIES),
      limit: limit + 1,
      before: cursor ? { createdAt: String(cursor.t), id: String(cursor.id) } : undefined,
    });
    return paginate(rows, limit, (r) => ({ t: r.createdAt, id: r.id }));
  }

  async getReport(id: string) {
    const r = await this.reports.adminGet(id);
    if (!r) throw notFound('Report not found');
    return r;
  }

  async updateReport(adminId: string, id: string, rawBody: unknown) {
    const body = bodyObject(rawBody);
    const status = optOneOf(body.status, 'status', REPORT_STATUSES);
    const decision = body.decision === undefined ? undefined : optString(body.decision, 'decision', { max: 1000, multiline: true });
    if (!status && decision === undefined) throw badRequest('Provide a status or a decision', 'VALIDATION_ERROR');
    const current = await this.getReport(id);
    const effectiveDecision = decision === undefined ? current.decision : decision;
    if (status && DECISION_REQUIRED.includes(status) && !effectiveDecision) throw badRequest('Record the moderation decision before closing or acting on a report', 'DECISION_REQUIRED');
    const reason = effectiveDecision ?? `Status changed to ${status}`;
    const updated = await this.reports.adminUpdate(id, { status, decision, reviewedBy: adminId }, {
      actionType: 'report_status_changed', adminId, targetUserId: current.reportedUserId, reason, reference: `report:${id}`,
      metadata: { from: current.status, to: status ?? current.status },
    });
    if (!updated) throw notFound('Report not found');
    return updated;
  }

  /* ───── support ───── */
  async listTickets(query: Record<string, unknown>) {
    const limit = intParam(query.limit, 'limit', { def: 25, min: 1, max: 100 });
    const cursor = decodeCursor(query.cursor);
    const rows = await this.support.adminList({
      status: optOneOf(query.status, 'status', TICKET_STATUSES),
      priority: optOneOf(query.priority, 'priority', TICKET_PRIORITIES),
      category: optOneOf(query.category, 'category', TICKET_CATEGORIES),
      limit: limit + 1,
      before: cursor ? { updatedAt: String(cursor.t), id: String(cursor.id) } : undefined,
    });
    return paginate(rows, limit, (t) => ({ t: t.updatedAt, id: t.id }));
  }

  async getTicket(id: string) {
    const t = await this.support.adminGet(id);
    if (!t) throw notFound('Ticket not found');
    return t;
  }

  async replyToTicket(adminId: string, id: string, rawBody: unknown) {
    const body = bodyObject(rawBody);
    const text = reqString(body.body, 'body', { min: 1, max: 2000, multiline: true });
    const nextStatus: TicketStatus | null = optOneOf(body.status, 'status', TICKET_STATUSES) ?? null;
    const t = await this.getTicket(id);
    const msg = await this.support.adminReply(id, adminId, text, nextStatus, {
      actionType: 'ticket_reply', adminId, targetUserId: t.ticket.userId, reason: `Replied to ${t.ticket.reference}`, reference: `ticket:${t.ticket.reference}`,
      metadata: nextStatus ? { status: nextStatus } : null,
    });
    if (!msg) throw notFound('Ticket not found');
    return msg;
  }

  async updateTicket(adminId: string, id: string, rawBody: unknown) {
    const body = bodyObject(rawBody);
    const status = optOneOf(body.status, 'status', TICKET_STATUSES);
    const priority = optOneOf(body.priority, 'priority', TICKET_PRIORITIES);
    const resolutionNote = body.resolutionNote === undefined ? undefined : optString(body.resolutionNote, 'resolutionNote', { max: 1000, multiline: true });
    if (!status && !priority && resolutionNote === undefined) throw badRequest('Nothing to update', 'VALIDATION_ERROR');
    const current = await this.getTicket(id);
    if ((status === 'resolved' || status === 'closed') && !(resolutionNote ?? current.ticket.resolutionNote)) {
      throw badRequest('Add resolution information before resolving or closing a ticket', 'RESOLUTION_REQUIRED');
    }
    const base = { adminId, targetUserId: current.ticket.userId, reference: `ticket:${current.ticket.reference}` };
    let result = current.ticket;
    if (status || resolutionNote !== undefined) {
      const u = await this.support.adminUpdate(id, { status, resolutionNote }, {
        ...base, actionType: 'ticket_status_changed', reason: resolutionNote ?? `Status changed to ${status ?? current.ticket.status}`, metadata: { from: current.ticket.status, to: status ?? current.ticket.status },
      });
      if (!u) throw notFound('Ticket not found');
      result = u;
    }
    if (priority && priority !== current.ticket.priority) {
      const u = await this.support.adminUpdate(id, { priority }, {
        ...base, actionType: 'ticket_priority_changed', reason: `Priority changed to ${priority}`, metadata: { from: current.ticket.priority, to: priority },
      });
      if (!u) throw notFound('Ticket not found');
      result = u;
    }
    return result;
  }

  /* ───── moderation history ───── */
  async listActions(query: Record<string, unknown>): Promise<Page<ModerationAction>> {
    const limit = intParam(query.limit, 'limit', { def: 25, min: 1, max: 100 });
    const cursor = decodeCursor(query.cursor);
    const rows = await this.moderation.listActions({
      targetUserId: query.targetUserId === undefined ? undefined : reqUuid(query.targetUserId, 'targetUserId'),
      limit: limit + 1,
      before: cursor ? { createdAt: String(cursor.t), id: String(cursor.id) } : undefined,
    });
    return paginate(rows, limit, (a) => ({ t: a.createdAt, id: a.id }));
  }
}

