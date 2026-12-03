import type { RateLimitRequestHandler } from 'express-rate-limit';
import type { RequestHandler } from 'express';
import type { Pool } from 'pg';
import type { LimiterName } from '../middleware/rateLimits.js';
import type { CleanupStatusRepository, MessageStore, UserRepository } from '../repositories/types.js';
import type { AdminService } from '../services/admin.js';
import type { MessageAccess } from '../services/messageAccess.js';
import type { PolicyService } from '../services/policy.js';
import type { RelationshipService } from '../services/relationships.js';
import type { ReportService } from '../services/reports.js';
import type { SupportService } from '../services/support.js';
import type { SystemService } from '../services/system.js';

/** Everything a route module needs. Built once in createApp. */
export interface RouteContext {
  pool: Pool;
  users: UserRepository;
  messageStore: MessageStore;
  cleanup: CleanupStatusRepository;
  access: MessageAccess;
  relationships: RelationshipService;
  reports: ReportService;
  support: SupportService;
  policy: PolicyService;
  system: SystemService;
  admin: AdminService;
  limiters: Record<LimiterName, RateLimitRequestHandler>;
  /** Clears the cached suspension state for a user (used right after suspend / reinstate). */
  forgetSuspension: (userId: string) => void;
  adminGate: RequestHandler;
  isAdminEmail: (email: string | null | undefined) => boolean;
  schemaCheck: () => Promise<unknown>;
}
