import { ApiError, FeatureUnavailableError, badRequest } from '../lib/errors.js';
import { bodyObject } from '../lib/validate.js';
import { logger } from '../lib/logger.js';
import { POLICY_DOCUMENTS, POLICY_DOCUMENT_IDS, POLICY_VERSION } from '../policy/versions.js';
import type { FeatureState, PolicyRepository } from '../repositories/types.js';

/**
 * auto     – enforce server-side as soon as the acceptance table exists (default).
 * strict   – always enforce; chat stays locked while the table is missing.
 * disabled – never enforce (operator override, logged at start-up).
 */
export type PolicyMode = 'auto' | 'strict' | 'disabled';

export function parsePolicyMode(raw: string | undefined): PolicyMode {
  return raw === 'strict' || raw === 'disabled' ? raw : 'auto';
}

export interface PolicyStatus {
  currentVersion: string;
  documents: { id: string; title: string }[];
  /** `enforced`: server blocks chat until accepted. `pending_database`: table missing, cannot be enforced yet. `disabled`: operator override. */
  enforcement: 'enforced' | 'pending_database' | 'disabled';
  persistence: FeatureState;
  accepted: boolean;
  acceptedAt: string | null;
}

const PROBE_TTL = 30_000;
const ACCEPTED_TTL = 60_000;

export class PolicyService {
  private probeCache: { at: number; state: FeatureState } | null = null;
  private acceptedCache = new Map<string, number>();

  constructor(private readonly repo: PolicyRepository, private readonly mode: PolicyMode) {
    if (mode === 'disabled') logger.warn('POLICY_ENFORCEMENT=disabled: policy acceptance is NOT enforced by the server');
  }

  private async persistence(): Promise<FeatureState> {
    const now = Date.now();
    if (this.probeCache && now - this.probeCache.at < PROBE_TTL) return this.probeCache.state;
    const state = await this.repo.probe();
    this.probeCache = { at: now, state };
    return state;
  }

  async status(userId: string): Promise<PolicyStatus> {
    const persistence = await this.persistence();
    const base = { currentVersion: POLICY_VERSION, documents: POLICY_DOCUMENTS.map((d) => ({ id: d.id, title: d.title })), persistence };
    if (persistence === 'unavailable') {
      return { ...base, enforcement: this.mode === 'disabled' ? 'disabled' : this.mode === 'strict' ? 'enforced' : 'pending_database', accepted: false, acceptedAt: null };
    }
    const acceptance = await this.repo.getAcceptance(userId, POLICY_VERSION);
    return { ...base, enforcement: this.mode === 'disabled' ? 'disabled' : 'enforced', accepted: !!acceptance, acceptedAt: acceptance?.acceptedAt ?? null };
  }

  /** Used by the route gate: may this user use chat features right now? */
  async isSatisfied(userId: string): Promise<boolean> {
    if (this.mode === 'disabled') return true;
    const key = `${userId}:${POLICY_VERSION}`;
    const cachedAt = this.acceptedCache.get(key);
    if (cachedAt && Date.now() - cachedAt < ACCEPTED_TTL) return true;
    const s = await this.status(userId);
    if (s.persistence === 'unavailable') return s.enforcement !== 'enforced';
    if (s.accepted) this.acceptedCache.set(key, Date.now());
    return s.accepted;
  }

  async accept(userId: string, rawBody: unknown): Promise<{ acceptedAt: string; version: string }> {
    const body = bodyObject(rawBody);
    if (body.version !== POLICY_VERSION) {
      throw new ApiError(409, 'POLICY_VERSION_MISMATCH', 'The policies were updated. Please reload and review the latest version.', { currentVersion: POLICY_VERSION });
    }
    const acknowledged = Array.isArray(body.acknowledged) ? body.acknowledged.filter((x): x is string => typeof x === 'string') : [];
    const missing = POLICY_DOCUMENT_IDS.filter((id) => !acknowledged.includes(id));
    if (missing.length > 0) throw badRequest('You must accept every policy document', 'POLICY_INCOMPLETE', { missing });
    if ((await this.persistence()) === 'unavailable') throw new FeatureUnavailableError('policy');
    const rec = await this.repo.recordAcceptance({ userId, policyVersion: POLICY_VERSION, documents: [...POLICY_DOCUMENT_IDS] });
    this.acceptedCache.set(`${userId}:${POLICY_VERSION}`, Date.now());
    return { acceptedAt: rec.acceptedAt, version: POLICY_VERSION };
  }
}
