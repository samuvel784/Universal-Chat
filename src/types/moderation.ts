/** Shapes returned by the safety, support, policy and admin APIs. */

export type FeatureState = 'available' | 'unavailable';
export type Capabilities = Record<'blocks' | 'mutes' | 'reports' | 'support' | 'policy' | 'moderation' | 'cleanup', FeatureState>;

export interface BlockedUser { userId: string; displayName: string; avatarUrl: string; uniqueId: number | null; blockedAt: string }
export interface MutedUser { userId: string; displayName: string; avatarUrl: string; uniqueId: number | null; mutedAt: string }

export const REPORT_CATEGORIES = [
  { value: 'harassment', label: 'Harassment or bullying' },
  { value: 'spam', label: 'Spam' },
  { value: 'impersonation', label: 'Impersonation' },
  { value: 'threats', label: 'Threatening behaviour' },
  { value: 'scam', label: 'Scam or fraud' },
  { value: 'suspicious_activity', label: 'Suspicious activity' },
  { value: 'inappropriate_behavior', label: 'Inappropriate behaviour' },
  { value: 'other', label: 'Other policy violation' },
] as const;
export type ReportCategory = (typeof REPORT_CATEGORIES)[number]['value'];

export const REPORT_STATUS_LABELS = {
  submitted: 'Submitted',
  under_review: 'Under Review',
  action_taken: 'Action Taken',
  resolved: 'Resolved',
  closed: 'Closed',
} as const;
export type ReportStatus = keyof typeof REPORT_STATUS_LABELS;

export interface ReporterReport { id: string; category: ReportCategory; status: ReportStatus; reportedName: string | null; createdAt: string; updatedAt: string }

export const TICKET_CATEGORIES = [
  { value: 'login', label: 'Login problem' },
  { value: 'authentication', label: 'Authentication issue' },
  { value: 'messaging', label: 'Messaging problem' },
  { value: 'friend_requests', label: 'Friend request problem' },
  { value: 'account', label: 'Account problem' },
  { value: 'privacy', label: 'Privacy question' },
  { value: 'safety', label: 'Safety concern' },
  { value: 'bug', label: 'Bug report' },
  { value: 'other', label: 'Other' },
] as const;
export type TicketCategory = (typeof TICKET_CATEGORIES)[number]['value'];

export const TICKET_STATUS_LABELS = { pending: 'Pending', under_review: 'Under Review', in_progress: 'In Progress', resolved: 'Resolved', closed: 'Closed' } as const;
export type TicketStatus = keyof typeof TICKET_STATUS_LABELS;
export const TICKET_PRIORITY_LABELS = { low: 'Low', normal: 'Normal', high: 'High', urgent: 'Urgent' } as const;
export type TicketPriority = keyof typeof TICKET_PRIORITY_LABELS;

export interface Ticket {
  id: string; reference: string; subject: string; category: TicketCategory; description: string; priority: TicketPriority; status: TicketStatus;
  resolutionNote: string | null; resolvedAt: string | null; createdAt: string; updatedAt: string;
}
export interface TicketMessage { id: string; ticketId: string; authorRole: 'user' | 'admin'; body: string; createdAt: string }

export interface PolicyStatus {
  currentVersion: string;
  documents: { id: string; title: string }[];
  enforcement: 'enforced' | 'pending_database' | 'disabled';
  persistence: FeatureState;
  accepted: boolean;
  acceptedAt: string | null;
}

export interface CleanupStatus {
  integrated: boolean;
  resetVersion: string | null;
  lastResetAt: string | null;
  schedule: { timezone: string; time: string; label: string };
  note: string;
}

/* admin */
export type Stat<T = number> = { available: true; value: T } | { available: false; reason: string };
export interface ModerationAction {
  id: string; actionType: string; adminId: string; adminName: string | null; targetUserId: string | null; targetName: string | null;
  reason: string; reference: string | null; createdAt: string;
}
export interface AdminOverview {
  totalUsers: Stat; activeUsers: Stat; pendingReports: Stat; reportsUnderReview: Stat; openTickets: Stat; suspendedAccounts: Stat;
  recentActions: Stat<ModerationAction[]>; dailyCleanup: CleanupStatus;
}
export interface AdminReport {
  id: string; reporterId: string; reporterName: string | null; reportedUserId: string; reportedName: string | null; category: ReportCategory;
  details: string | null; messageRef: string | null; evidence: { text: string; sentAt: number; context: 'direct' | 'general' } | null;
  status: ReportStatus; decision: string | null; reviewedBy: string | null; reviewedAt: string | null; createdAt: string; updatedAt: string;
}
export interface AdminTicket extends Ticket { userId: string; userName: string | null }
export interface AdminAccount {
  id: string; email: string; displayName: string; avatarUrl: string; uniqueId: number | null; createdAt: string; status: string; isAdmin: boolean;
  suspension?: { reason: string; suspendedAt: string; until: string | null } | null; suspensionStatusAvailable?: boolean;
}
export interface Page<T> { items: T[]; nextCursor: string | null }
