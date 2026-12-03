import { ApiError, badRequest, conflict, notFound } from '../lib/errors.js';
import { bodyObject, oneOf, optString, reqUuid } from '../lib/validate.js';
import type { MessageStore, ReportEvidence, ReportRecord, ReportRepository, UserRepository } from '../repositories/types.js';
import { REPORT_CATEGORIES } from '../repositories/types.js';
import type { MessageAccess } from './messageAccess.js';

export const MAX_REPORTS_PER_DAY = 10;
const EVIDENCE_MAX = 1000;

/** What a reporter may see about their own report. Internal decisions and reviewer identity are excluded. */
export interface ReporterReportView {
  id: string;
  category: ReportRecord['category'];
  status: ReportRecord['status'];
  reportedName: string | null;
  createdAt: string;
  updatedAt: string;
}

export const toReporterView = (r: ReportRecord): ReporterReportView => ({
  id: r.id, category: r.category, status: r.status, reportedName: r.reportedName, createdAt: r.createdAt, updatedAt: r.updatedAt,
});

export class ReportService {
  constructor(
    private readonly repo: ReportRepository,
    private readonly users: UserRepository,
    private readonly messages: MessageStore,
    private readonly access: MessageAccess,
  ) {}

  async submit(reporterId: string, rawBody: unknown): Promise<ReporterReportView> {
    const body = bodyObject(rawBody);
    const category = oneOf(body.category, 'category', REPORT_CATEGORIES);
    const details = optString(body.details, 'details', { max: 1000, multiline: true });
    const messageId = body.messageId == null || body.messageId === '' ? null : reqUuid(body.messageId, 'messageId');
    let reportedUserId = body.userId == null || body.userId === '' ? null : reqUuid(body.userId, 'userId');

    let evidence: ReportEvidence | null = null;
    if (messageId) {
      const msg = await this.messages.getForAccess(messageId);
      // Same answer whether the message is missing or just not visible to the reporter (no existence leak).
      if (!msg || !(await this.access.canAccess(reporterId, msg))) throw notFound('Message not found');
      if (reportedUserId && reportedUserId !== msg.sender_id) throw badRequest('That message was not sent by the reported user', 'VALIDATION_ERROR');
      reportedUserId = msg.sender_id;
      evidence = { text: msg.text.slice(0, EVIDENCE_MAX), sentAt: msg.created_at, context: msg.conversation_id ? 'direct' : 'general' };
    }
    if (!reportedUserId) throw badRequest('Choose a user or a message to report', 'VALIDATION_ERROR');
    if (reportedUserId === reporterId) throw badRequest('You can’t report yourself', 'CANNOT_TARGET_SELF');
    if (!(await this.users.findPublic(reportedUserId))) throw notFound('User not found');

    if (await this.repo.hasActiveDuplicate(reporterId, reportedUserId, messageId)) {
      throw conflict('You already have an open report for this. We’ll update its status as it progresses.', 'DUPLICATE_REPORT');
    }
    const since = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
    if ((await this.repo.countSince(reporterId, since)) >= MAX_REPORTS_PER_DAY) {
      throw new ApiError(429, 'REPORT_LIMIT', `You can submit up to ${MAX_REPORTS_PER_DAY} reports per day.`);
    }
    const created = await this.repo.create({ reporterId, reportedUserId, category, details, messageRef: messageId, evidence });
    return toReporterView(created);
  }

  async mine(reporterId: string): Promise<ReporterReportView[]> {
    return (await this.repo.listByReporter(reporterId, 50)).map(toReporterView);
  }
}

