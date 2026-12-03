import type {
  CleanupStatus, CleanupStatusRepository, Feature, FeatureState, ModerationRepository, PolicyRepository, RelationshipRepository, ReportRepository, SupportRepository,
} from '../repositories/types.js';

export type Capabilities = Record<Feature, FeatureState>;

export const RESET_SCHEDULE = { timezone: 'Asia/Kolkata', time: '03:00', label: '3:00 AM IST' } as const;

export interface CleanupStatusView extends CleanupStatus {
  schedule: typeof RESET_SCHEDULE;
  /** Plain-language note so the UI never implies a reset ran when nothing has recorded one. */
  note: string;
}

const TTL = 30_000;

export class SystemService {
  private cache: { at: number; value: Capabilities } | null = null;

  constructor(
    private readonly repos: {
      relationships: RelationshipRepository; reports: ReportRepository; support: SupportRepository;
      policy: PolicyRepository; moderation: ModerationRepository; cleanup: CleanupStatusRepository;
    },
  ) {}

  async capabilities(force = false): Promise<Capabilities> {
    if (!force && this.cache && Date.now() - this.cache.at < TTL) return this.cache.value;
    const r = this.repos;
    const [rel, reports, support, policy, moderation, cleanup] = await Promise.all([
      r.relationships.probe(), r.reports.probe(), r.support.probe(), r.policy.probe(), r.moderation.probe(), r.cleanup.probe(),
    ]);
    const value: Capabilities = { blocks: rel, mutes: rel, reports, support, policy, moderation, cleanup };
    this.cache = { at: Date.now(), value };
    return value;
  }

  async cleanupStatus(): Promise<CleanupStatusView> {
    const s = await this.repos.cleanup.getStatus();
    return {
      ...s,
      schedule: RESET_SCHEDULE,
      note: s.integrated
        ? 'The server has recorded its most recent daily reset.'
        : 'No daily reset has been recorded by the server yet. Automatic clearing is not confirmed.',
    };
  }
}
