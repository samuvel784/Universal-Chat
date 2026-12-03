import type { FeatureState, PolicyAcceptance, PolicyRepository } from '../types.js';
import { guarded, iso, probeQuery, type Db } from './helpers.js';

/** Table `policy_acceptances` (Phase 2). No IP address or device data is stored. */
export class PgPolicyRepository implements PolicyRepository {
  constructor(private readonly pool: Db) {}

  probe(): Promise<FeatureState> {
    return probeQuery(this.pool, 'SELECT user_id, policy_version, documents, accepted_at FROM policy_acceptances LIMIT 0');
  }

  getAcceptance(userId: string, policyVersion: string): Promise<PolicyAcceptance | null> {
    return guarded('policy', async () => {
      const { rows } = await this.pool.query<{ accepted_at: Date }>(
        'SELECT accepted_at FROM policy_acceptances WHERE user_id = $1 AND policy_version = $2',
        [userId, policyVersion],
      );
      return rows[0] ? { userId, policyVersion, acceptedAt: iso(rows[0].accepted_at) } : null;
    });
  }

  recordAcceptance(input: { userId: string; policyVersion: string; documents: string[] }): Promise<PolicyAcceptance> {
    return guarded('policy', async () => {
      const { rows } = await this.pool.query<{ accepted_at: Date }>(
        `INSERT INTO policy_acceptances (user_id, policy_version, documents)
         VALUES ($1, $2, $3)
         ON CONFLICT (user_id, policy_version) DO UPDATE SET user_id = EXCLUDED.user_id
         RETURNING accepted_at`,
        [input.userId, input.policyVersion, input.documents],
      );
      return { userId: input.userId, policyVersion: input.policyVersion, acceptedAt: iso(rows[0].accepted_at) };
    });
  }
}
