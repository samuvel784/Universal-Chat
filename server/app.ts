import cookieParser from 'cookie-parser';
import cors from 'cors';
import express, { type NextFunction, type Request, type RequestHandler, type Response } from 'express';
import helmet from 'helmet';
import type { Pool } from 'pg';
import { ApiError, FeatureUnavailableError } from './lib/errors.js';
import { logger, requestLogger } from './lib/logger.js';
import { requireAuth } from './middleware/auth.js';
import { createActiveAccountGate, createAdminGate, createPolicyGate } from './middleware/gates.js';
import { createRateLimiters, type LimiterName } from './middleware/rateLimits.js';
import type {
  AdminDirectory, CleanupStatusRepository, MessageStore, ModerationRepository, PolicyRepository, RelationshipRepository, ReportRepository,
  SupportRepository, UserRepository,
} from './repositories/types.js';
import { createAdminRouter } from './routes/admin.js';
import { createAuthRouter } from './routes/auth.js';
import type { RouteContext } from './routes/context.js';
import { createFriendsRouter } from './routes/friends.js';
import { createMessagesRouter } from './routes/messages.js';
import { createNotificationsRouter } from './routes/notifications.js';
import { createPresenceRouter } from './routes/presence.js';
import { createBlocksRouter, createMutesRouter } from './routes/relationships.js';
import { createPolicyRouter, createReportsRouter, createSupportRouter, createSystemRouter } from './routes/safety.js';
import { createUsersRouter } from './routes/users.js';
import { AdminService } from './services/admin.js';
import { MessageAccess } from './services/messageAccess.js';
import { PolicyService, parsePolicyMode, type PolicyMode } from './services/policy.js';
import { RelationshipService } from './services/relationships.js';
import { ReportService } from './services/reports.js';
import { SupportService } from './services/support.js';
import { isPushConfigured } from './services/push.js';
import { SystemService } from './services/system.js';

export interface AppRepositories {
  users: UserRepository;
  messageStore: MessageStore;
  relationships: RelationshipRepository;
  reports: ReportRepository;
  support: SupportRepository;
  policy: PolicyRepository;
  moderation: ModerationRepository;
  cleanup: CleanupStatusRepository;
  admins: AdminDirectory;
}

export interface AppOptions extends AppRepositories {
  pool: Pool;
  policyMode?: PolicyMode;
  rateLimits?: Partial<Record<LimiterName, { windowMs?: number; max?: number }>>;
  allowedOrigins?: string[];
  /** Detailed legacy-schema check, exposed to administrators only. */
  schemaCheck?: () => Promise<unknown>;
  /** Requests wait for this before being handled (optional start-up migration). */
  startup?: Promise<void>;
}

export function createApp(opts: AppOptions): express.Express {
  const app = express();
  const origins = opts.allowedOrigins ?? (process.env.CORS_ORIGIN || 'https://universal-chat-area.vercel.app').split(',').map((s) => s.trim());

  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use(helmet({
    // This server only returns JSON: lock the CSP down completely.
    contentSecurityPolicy: { useDefaults: false, directives: { defaultSrc: ["'none'"], frameAncestors: ["'none'"] } },
    crossOriginOpenerPolicy: { policy: 'unsafe-none' },
    crossOriginEmbedderPolicy: false,
  }));
  app.use(cors({ origin: origins, credentials: true, methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'] }));
  app.use(express.json({ limit: '16kb' }));
  app.use(cookieParser());
  app.use(requestLogger);
  app.use((_req, res, next) => { res.setHeader('Cache-Control', 'no-store'); next(); });

  if (opts.startup) {
    const ready = opts.startup;
    app.use((_req, res, next) => {
      ready.then(() => next(), (err) => {
        logger.error('start-up task failed', { error: (err as Error).message });
        res.status(500).json({ error: 'Server initialization failed', code: 'INIT_FAILED' });
      });
    });
  }

  const limiters = createRateLimiters(opts.rateLimits);
  app.use(limiters.global);

  const access = new MessageAccess(opts.messageStore);
  const relationships = new RelationshipService(opts.relationships, opts.users);
  const system = new SystemService({
    relationships: opts.relationships, reports: opts.reports, support: opts.support, policy: opts.policy, moderation: opts.moderation, cleanup: opts.cleanup,
  });
  const activeGate = createActiveAccountGate(opts.moderation);
  const policy = new PolicyService(opts.policy, opts.policyMode ?? parsePolicyMode(process.env.POLICY_ENFORCEMENT));

  const ctx: RouteContext = {
    pool: opts.pool, users: opts.users, messageStore: opts.messageStore, cleanup: opts.cleanup, access, relationships, system, policy, limiters,
    reports: new ReportService(opts.reports, opts.users, opts.messageStore, access),
    support: new SupportService(opts.support),
    admin: new AdminService(opts.users, opts.reports, opts.support, opts.moderation, opts.admins, system),
    forgetSuspension: (id) => activeGate.forget(id),
    adminGate: createAdminGate(opts.users, opts.admins),
    isAdminEmail: (email) => opts.admins.isAdminEmail(email),
    schemaCheck: opts.schemaCheck ?? (async () => null),
  };

  const authed: RequestHandler[] = [requireAuth, activeGate];
  const chat: RequestHandler[] = [...authed, createPolicyGate(policy)];

  // `push` only reports whether VAPID keys are present; it never exposes them.
  // `db` proves the serverless function can reach Postgres. Detailed diagnostics
  // (`dbCode`, `dbHost`) are only included when HEALTH_DEBUG=true, so production
  // does not reveal connection details to anonymous callers.
  const healthDebug = process.env.HEALTH_DEBUG === 'true';
  app.get('/api/health', async (_req, res) => {
    let db = false;
    let dbCode: string | undefined;
    try {
      await opts.pool.query('select 1');
      db = true;
    } catch (err) {
      const e = err as { code?: string; name?: string };
      dbCode = e.code ?? e.name ?? 'UNKNOWN';
    }
    let dbHost: string | undefined;
    if (!db && healthDebug) {
      try { dbHost = new URL((process.env.DATABASE_URL ?? '').trim().replace(/^['"]|['"]$/g, '')).hostname || 'empty'; }
      catch { dbHost = 'unparseable'; }
    }
    res.json({
      status: 'ok', timestamp: new Date().toISOString(), push: isPushConfigured(), db,
      ...(healthDebug && dbCode ? { dbCode } : {}),
      ...(healthDebug && dbHost ? { dbHost } : {}),
    });
  });

  app.use('/api/auth', createAuthRouter(ctx, opts.moderation));
  app.use('/api/system', ...authed, createSystemRouter(ctx));
  app.use('/api/policy', ...authed, createPolicyRouter(ctx));
  app.use('/api/support', ...authed, createSupportRouter(ctx));
  app.use('/api/messages', ...chat, createMessagesRouter(ctx));
  app.use('/api/notifications', ...chat, createNotificationsRouter(ctx));
  app.use('/api/presence', ...authed, createPresenceRouter(ctx));
  app.use('/api/friends', ...chat, createFriendsRouter(ctx));
  app.use('/api/users', ...chat, createUsersRouter(ctx));
  app.use('/api/blocks', ...chat, createBlocksRouter(ctx));
  app.use('/api/mutes', ...chat, createMutesRouter(ctx));
  app.use('/api/reports', ...chat, createReportsRouter(ctx));
  app.use('/api/admin', ...authed, ctx.adminGate, limiters.admin, createAdminRouter(ctx));

  app.use('/api', (_req, res) => { res.status(404).json({ error: 'Not found', code: 'NOT_FOUND' }); });

  app.use((err: unknown, req: Request, res: Response, next: NextFunction) => {
    if (res.headersSent) { next(err); return; }
    const requestId = res.locals.requestId as string | undefined;
    if (err instanceof ApiError) {
      res.status(err.status).json({ error: err.message, code: err.code, ...(err.details !== undefined ? { details: err.details } : {}) });
      return;
    }
    if (err instanceof FeatureUnavailableError) {
      res.status(503).json({ error: 'This feature isn’t available yet.', code: 'FEATURE_UNAVAILABLE', feature: err.feature });
      return;
    }
    const type = (err as { type?: string }).type;
    if (type === 'entity.parse.failed') { res.status(400).json({ error: 'Request body is not valid JSON', code: 'INVALID_JSON' }); return; }
    if (type === 'entity.too.large') { res.status(413).json({ error: 'Request body is too large', code: 'PAYLOAD_TOO_LARGE' }); return; }
    const pg = err as { code?: string; message?: string };
    logger.error('unhandled error', { requestId, path: req.path, pgCode: pg.code, error: pg.message });
    res.status(500).json({ error: 'Internal server error', code: 'INTERNAL', requestId });
  });

  return app;
}
