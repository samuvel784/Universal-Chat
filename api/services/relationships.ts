import { ApiError, FeatureUnavailableError, badRequest, notFound } from '../lib/errors.js';
import { logger } from '../lib/logger.js';
import type { RelationshipEntry, RelationshipRepository, UserRepository } from '../repositories/types.js';

export const MAX_BLOCKS = 500;
export const MAX_MUTES = 500;

/** Deliberately vague: the blocked person must not learn that they were blocked. */
export const MESSAGE_NOT_ALLOWED = () => new ApiError(403, 'MESSAGE_NOT_ALLOWED', 'This message couldn’t be delivered.');
export const ACTION_NOT_ALLOWED = () => new ApiError(403, 'ACTION_NOT_ALLOWED', 'This action isn’t available right now.');

let warned = false;

export class RelationshipService {
  constructor(
    private readonly repo: RelationshipRepository,
    private readonly users: UserRepository,
  ) {}

  /**
   * Reads treat "tables not created yet" as "no blocks/mutes exist" — logically true
   * because nobody can have created one. Writes never take this shortcut.
   */
  private async tolerant<T>(fn: () => Promise<T>, empty: T): Promise<T> {
    try {
      return await fn();
    } catch (err) {
      if (err instanceof FeatureUnavailableError) {
        if (!warned) {
          warned = true;
          logger.warn('block/mute tables are missing; treating relationships as empty (Phase 2 not applied)');
        }
        return empty;
      }
      throw err;
    }
  }

  private async requireTarget(actorId: string, targetId: string, verb: string) {
    if (actorId === targetId) throw badRequest(`You can’t ${verb} yourself`, 'CANNOT_TARGET_SELF');
    const target = await this.users.findPublic(targetId);
    if (!target) throw notFound('User not found');
    return target;
  }

  async block(blockerId: string, targetId: string): Promise<{ created: boolean }> {
    await this.requireTarget(blockerId, targetId, 'block');
    if (await this.repo.countBlocks(blockerId) >= MAX_BLOCKS) throw badRequest(`You can block at most ${MAX_BLOCKS} people`, 'LIMIT_REACHED');
    return this.repo.addBlock(blockerId, targetId);
  }

  unblock(blockerId: string, targetId: string) { return this.repo.removeBlock(blockerId, targetId); }
  listBlocks(blockerId: string): Promise<RelationshipEntry[]> { return this.repo.listBlocks(blockerId); }

  async mute(muterId: string, targetId: string): Promise<{ created: boolean }> {
    await this.requireTarget(muterId, targetId, 'mute');
    if (await this.repo.countMutes(muterId) >= MAX_MUTES) throw badRequest(`You can mute at most ${MAX_MUTES} people`, 'LIMIT_REACHED');
    return this.repo.addMute(muterId, targetId);
  }

  unmute(muterId: string, targetId: string) { return this.repo.removeMute(muterId, targetId); }
  listMutes(muterId: string): Promise<RelationshipEntry[]> { return this.repo.listMutes(muterId); }

  /** Throws a generic 403 when either participant has blocked the other. */
  async assertCanMessage(a: string, b: string): Promise<void> {
    const pair = await this.tolerant(() => this.repo.blockPair(a, b), { aBlockedB: false, bBlockedA: false });
    if (pair.aBlockedB || pair.bBlockedA) throw MESSAGE_NOT_ALLOWED();
  }

  /** Friend-request variant: the blocker gets a clear message, the blocked person a neutral one. */
  async assertCanRequestFriend(requesterId: string, targetId: string): Promise<void> {
    const pair = await this.tolerant(() => this.repo.blockPair(requesterId, targetId), { aBlockedB: false, bBlockedA: false });
    if (pair.aBlockedB) throw new ApiError(409, 'BLOCKED_BY_YOU', 'Unblock this person before sending a friend request.');
    if (pair.bBlockedA) throw ACTION_NOT_ALLOWED();
  }

  async hasBlockEitherWay(a: string, b: string): Promise<boolean> {
    const pair = await this.tolerant(() => this.repo.blockPair(a, b), { aBlockedB: false, bBlockedA: false });
    return pair.aBlockedB || pair.bBlockedA;
  }

  blockedIds(userId: string) {
    return this.tolerant(() => this.repo.blockedIdsFor(userId), { blockedByMe: [] as string[], blockedMe: [] as string[] });
  }

  withBlockEitherWay(userId: string, ids: string[]) {
    return this.tolerant(() => this.repo.withBlockEitherWay(userId, ids), [] as string[]);
  }

  isMuted(muterId: string, mutedId: string) {
    return this.tolerant(() => this.repo.isMuted(muterId, mutedId), false);
  }

  /** Recipients who should NOT get an unread notification from `senderId` (blocked either way, or muted). */
  async suppressedRecipients(senderId: string, recipientIds: string[]): Promise<Set<string>> {
    const [blocked, muted] = await Promise.all([
      this.tolerant(() => this.repo.withBlockEitherWay(senderId, recipientIds), [] as string[]),
      this.tolerant(() => this.repo.recipientsWhoMuted(senderId, recipientIds), [] as string[]),
    ]);
    return new Set([...blocked, ...muted]);
  }
}
