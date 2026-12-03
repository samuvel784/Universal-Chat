/**
 * Repository contracts for Universal Chat Area.
 *
 * Phase 1 ships these interfaces plus Postgres implementations in ./pg.
 * Implementations for features whose tables do not exist yet (see
 * PHASE_2_DATABASE_REQUIREMENTS.md) throw FeatureUnavailableError.
 * Nothing here is backed by memory or browser storage.
 */

export type Feature = 'blocks' | 'mutes' | 'reports' | 'support' | 'policy' | 'moderation' | 'cleanup';
export type FeatureState = 'available' | 'unavailable';

export interface Probeable {
  /** Cheap check that the backing tables exist. Never throws for "missing". */
  probe(): Promise<FeatureState>;
}

/* ───────────── users (existing `users` table) ───────────── */

export interface PublicUser {
  id: string;
  displayName: string;
  avatarUrl: string;
  uniqueId: number | null;
}

export interface AccountRecord extends PublicUser {
  email: string;
  createdAt: string;
  status: string;
}

export interface UserRepository {
  findPublic(id: string): Promise<PublicUser | null>;
  findAccount(id: string): Promise<AccountRecord | null>;
  countAll(): Promise<number>;
  searchAccounts(query: string, limit: number): Promise<AccountRecord[]>;
}

/* ───────────── blocking and muting (Phase 2 tables) ───────────── */

export interface RelationshipEntry extends PublicUser {
  /** ISO timestamp the block/mute was created. */
  createdAt: string;
}

export interface BlockPair {
  aBlockedB: boolean;
  bBlockedA: boolean;
}

export interface RelationshipRepository extends Probeable {
  addBlock(blockerId: string, blockedId: string): Promise<{ created: boolean }>;
  removeBlock(blockerId: string, blockedId: string): Promise<boolean>;
  listBlocks(blockerId: string): Promise<RelationshipEntry[]>;
  countBlocks(blockerId: string): Promise<number>;

  addMute(muterId: string, mutedId: string): Promise<{ created: boolean }>;
  removeMute(muterId: string, mutedId: string): Promise<boolean>;
  listMutes(muterId: string): Promise<RelationshipEntry[]>;
  countMutes(muterId: string): Promise<number>;

  /** Block state between two users, in both directions. */
  blockPair(a: string, b: string): Promise<BlockPair>;
  /** Everyone `userId` has blocked, and everyone who has blocked `userId`. */
  blockedIdsFor(userId: string): Promise<{ blockedByMe: string[]; blockedMe: string[] }>;
  /** Subset of `otherIds` that have any block with `userId` in either direction. */
  withBlockEitherWay(userId: string, otherIds: string[]): Promise<string[]>;
  /** Subset of `recipientIds` that have muted `senderId`. */
  recipientsWhoMuted(senderId: string, recipientIds: string[]): Promise<string[]>;
  /** Whether `muterId` has muted `mutedId`. */
  isMuted(muterId: string, mutedId: string): Promise<boolean>;
}

/* ───────────── messages (existing `messages`, `message_reactions`) ───────────── */

export interface StoredMessage {
  id: string;
  sender_id: string;
  text: string;
  reply_to_id: string | null;
  conversation_id: string | null;
  created_at: number;
  edited_at: number | null;
  sender_name: string;
  sender_avatar_url: string;
  sender_avatar_color: string;
  reactions: Record<string, string[]>;
}

export interface MessageAccessRow {
  id: string;
  sender_id: string;
  text: string;
  conversation_id: string | null;
  created_at: number;
}

export interface MessageStore {
  areFriends(a: string, b: string): Promise<boolean>;
  listConversation(conversationId: string, before: number, since: number, limit: number): Promise<StoredMessage[]>;
  listGeneral(userId: string, before: number, since: number, limit: number, excludeSenderIds: string[]): Promise<StoredMessage[]>;
  insert(msg: { id: string; senderId: string; text: string; replyToId: string | null; conversationId: string | null; createdAt: number }): Promise<StoredMessage | null>;
  updateText(id: string, senderId: string, text: string, editedAt: number): Promise<{ id: string; text: string; edited_at: number } | null>;
  delete(id: string, senderId: string): Promise<boolean>;
  getForAccess(id: string): Promise<MessageAccessRow | null>;
  setReaction(messageId: string, userId: string, emoji: string, add: boolean): Promise<void>;
}

/* ───────────── daily reset status (Phase 2 table) ───────────── */

export interface CleanupStatus {
  /** True only when the database scheduler has recorded at least one reset. */
  integrated: boolean;
  resetVersion: string | null;
  lastResetAt: string | null;
}

export interface CleanupStatusRepository extends Probeable {
  getStatus(): Promise<CleanupStatus>;
}

/* ───────────── policy acceptance (Phase 2 table) ───────────── */

export interface PolicyAcceptance {
  userId: string;
  policyVersion: string;
  acceptedAt: string;
}

export interface PolicyRepository extends Probeable {
  getAcceptance(userId: string, policyVersion: string): Promise<PolicyAcceptance | null>;
  recordAcceptance(input: { userId: string; policyVersion: string; documents: string[] }): Promise<PolicyAcceptance>;
}

/* ───────────── reports (Phase 2 table) ───────────── */

export const REPORT_CATEGORIES = [
  'harassment',
  'spam',
  'impersonation',
  'threats',
  'scam',
  'suspicious_activity',
  'inappropriate_behavior',
  'other',
] as const;
export type ReportCategory = (typeof REPORT_CATEGORIES)[number];

export const REPORT_STATUSES = ['submitted', 'under_review', 'action_taken', 'resolved', 'closed'] as const;
export type ReportStatus = (typeof REPORT_STATUSES)[number];

/** Copy of the reported message taken at report time, because messages are deleted daily. */
export interface ReportEvidence {
  text: string;
  sentAt: number;
  context: 'direct' | 'general';
}

export interface ReportRecord {
  id: string;
  reporterId: string;
  reporterName: string | null;
  reportedUserId: string;
  reportedName: string | null;
  category: ReportCategory;
  details: string | null;
  /** Message id at report time. Deliberately not a foreign key. */
  messageRef: string | null;
  evidence: ReportEvidence | null;
  status: ReportStatus;
  decision: string | null;
  reviewedBy: string | null;
  reviewedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AuditEntry {
  actionType: ModerationActionType;
  adminId: string;
  targetUserId: string | null;
  reason: string;
  /** e.g. `report:<uuid>` or `ticket:UC-...` */
  reference: string | null;
  metadata?: Record<string, unknown> | null;
}

export interface ReportFilter {
  status?: ReportStatus;
  category?: ReportCategory;
  reportedUserId?: string;
  limit: number;
  before?: { createdAt: string; id: string };
}

export interface ReportRepository extends Probeable {
  create(input: {
    reporterId: string;
    reportedUserId: string;
    category: ReportCategory;
    details: string | null;
    messageRef: string | null;
    evidence: ReportEvidence | null;
  }): Promise<ReportRecord>;
  hasActiveDuplicate(reporterId: string, reportedUserId: string, messageRef: string | null): Promise<boolean>;
  countSince(reporterId: string, sinceIso: string): Promise<number>;
  listByReporter(reporterId: string, limit: number): Promise<ReportRecord[]>;
  adminList(filter: ReportFilter): Promise<ReportRecord[]>;
  adminGet(id: string): Promise<ReportRecord | null>;
  /** Applies the patch and writes the audit row in one transaction. */
  adminUpdate(id: string, patch: { status?: ReportStatus; decision?: string | null; reviewedBy: string }, audit: AuditEntry): Promise<ReportRecord | null>;
  countByStatus(status: ReportStatus): Promise<number>;
}

/* ───────────── support tickets (Phase 2 tables) ───────────── */

export const TICKET_CATEGORIES = [
  'login',
  'authentication',
  'messaging',
  'friend_requests',
  'account',
  'privacy',
  'safety',
  'bug',
  'other',
] as const;
export type TicketCategory = (typeof TICKET_CATEGORIES)[number];

export const TICKET_STATUSES = ['pending', 'under_review', 'in_progress', 'resolved', 'closed'] as const;
export type TicketStatus = (typeof TICKET_STATUSES)[number];
export const OPEN_TICKET_STATUSES: readonly TicketStatus[] = ['pending', 'under_review', 'in_progress'];

export const TICKET_PRIORITIES = ['low', 'normal', 'high', 'urgent'] as const;
export type TicketPriority = (typeof TICKET_PRIORITIES)[number];

export interface TicketRecord {
  id: string;
  reference: string;
  userId: string;
  userName: string | null;
  subject: string;
  category: TicketCategory;
  description: string;
  priority: TicketPriority;
  status: TicketStatus;
  resolutionNote: string | null;
  resolvedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface TicketMessage {
  id: string;
  ticketId: string;
  authorRole: 'user' | 'admin';
  body: string;
  createdAt: string;
}

export interface TicketFilter {
  status?: TicketStatus;
  priority?: TicketPriority;
  category?: TicketCategory;
  limit: number;
  before?: { updatedAt: string; id: string };
}

export interface SupportRepository extends Probeable {
  createTicket(input: { reference: string; userId: string; subject: string; category: TicketCategory; description: string; priority: TicketPriority }): Promise<TicketRecord>;
  countOpenForUser(userId: string): Promise<number>;
  listForUser(userId: string, limit: number): Promise<TicketRecord[]>;
  /** Returns null when the ticket does not exist OR belongs to someone else. */
  getForUser(ticketId: string, userId: string): Promise<{ ticket: TicketRecord; messages: TicketMessage[] } | null>;
  addUserMessage(ticketId: string, userId: string, body: string): Promise<TicketMessage | null>;
  countUserMessages(ticketId: string): Promise<number>;

  adminList(filter: TicketFilter): Promise<TicketRecord[]>;
  adminGet(ticketId: string): Promise<{ ticket: TicketRecord; messages: TicketMessage[] } | null>;
  adminReply(ticketId: string, adminId: string, body: string, nextStatus: TicketStatus | null, audit: AuditEntry): Promise<TicketMessage | null>;
  adminUpdate(ticketId: string, patch: { status?: TicketStatus; priority?: TicketPriority; resolutionNote?: string | null }, audit: AuditEntry): Promise<TicketRecord | null>;
  countOpen(): Promise<number>;
}

/* ───────────── moderation, suspension, audit (Phase 2 tables) ───────────── */

export const MODERATION_ACTION_TYPES = [
  'suspend_account',
  'reinstate_account',
  'report_status_changed',
  'ticket_status_changed',
  'ticket_priority_changed',
  'ticket_reply',
] as const;
export type ModerationActionType = (typeof MODERATION_ACTION_TYPES)[number];

export interface ModerationAction {
  id: string;
  actionType: ModerationActionType;
  adminId: string;
  adminName: string | null;
  targetUserId: string | null;
  targetName: string | null;
  reason: string;
  reference: string | null;
  createdAt: string;
}

export interface Suspension {
  id: string;
  userId: string;
  reason: string;
  suspendedAt: string;
  /** Null means "until reinstated". */
  until: string | null;
}

export interface ModerationRepository extends Probeable {
  getActiveSuspension(userId: string): Promise<Suspension | null>;
  /** Writes the suspension and its audit row in one transaction. */
  suspend(input: { userId: string; adminId: string; reason: string; until: string | null; reference: string | null }): Promise<Suspension>;
  /** Ends every active suspension for the user and writes the audit row in one transaction. */
  reinstate(input: { userId: string; adminId: string; reason: string }): Promise<boolean>;
  countActiveSuspensions(): Promise<number>;
  listActions(filter: { targetUserId?: string; limit: number; before?: { createdAt: string; id: string } }): Promise<ModerationAction[]>;
  listForTarget(userId: string, limit: number): Promise<ModerationAction[]>;
}

/* ───────────── admins (environment allowlist) ───────────── */

export interface AdminDirectory {
  isAdminEmail(email: string | null | undefined): boolean;
}
