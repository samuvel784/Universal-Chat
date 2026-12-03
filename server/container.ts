import type { Pool } from 'pg';
import { adminDirectoryFromEnv } from './middleware/gates.js';
import { PgCleanupStatusRepository } from './repositories/pg/cleanup.js';
import { PgMessageStore } from './repositories/pg/messages.js';
import { PgModerationRepository } from './repositories/pg/moderation.js';
import { PgPolicyRepository } from './repositories/pg/policy.js';
import { PgRelationshipRepository } from './repositories/pg/relationships.js';
import { PgReportRepository } from './repositories/pg/reports.js';
import { PgSupportRepository } from './repositories/pg/support.js';
import { PgUserRepository } from './repositories/pg/users.js';
import type { AppRepositories } from './app.js';

/** Production wiring: every repository backed by the shared Postgres pool. */
export function createPgRepositories(pool: Pool): AppRepositories {
  return {
    users: new PgUserRepository(pool),
    messageStore: new PgMessageStore(pool),
    relationships: new PgRelationshipRepository(pool),
    reports: new PgReportRepository(pool),
    support: new PgSupportRepository(pool),
    policy: new PgPolicyRepository(pool),
    moderation: new PgModerationRepository(pool),
    cleanup: new PgCleanupStatusRepository(pool),
    admins: adminDirectoryFromEnv(),
  };
}
