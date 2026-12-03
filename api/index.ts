import 'dotenv/config';
import pool, { migrate, validateSchema } from './db.js';
import { createApp } from './app.js';
import { createPgRepositories } from './container.js';
import { logger } from './lib/logger.js';

/**
 * Vercel entry point. The legacy schema bootstrap that used to run on every cold start is now opt-in
 * (DB_AUTO_MIGRATE=true): schema changes belong to the controlled Phase 2 process, and the previous
 * unauthenticated `POST /api/migrate` endpoint has been removed.
 */
const startup = process.env.DB_AUTO_MIGRATE === 'true'
  ? migrate().then(() => logger.info('legacy schema bootstrap finished'))
  : undefined;

const app = createApp({ pool, ...createPgRepositories(pool), schemaCheck: validateSchema, startup });

export default app;
