import { isUuid } from '../lib/validate.js';
import type { MessageAccessRow, MessageStore } from '../repositories/types.js';

export interface ConversationParts {
  a: string;
  b: string;
}

/** Direct-message conversation ids are `<uuidA>_<uuidB>` (sorted), derived from friendships. */
export function parseConversationId(id: unknown): ConversationParts | null {
  if (typeof id !== 'string') return null;
  const parts = id.split('_');
  if (parts.length !== 2 || !isUuid(parts[0]) || !isUuid(parts[1]) || parts[0] === parts[1]) return null;
  return { a: parts[0].toLowerCase(), b: parts[1].toLowerCase() };
}

export function otherParticipant(parts: ConversationParts, userId: string): string | null {
  if (parts.a === userId) return parts.b;
  if (parts.b === userId) return parts.a;
  return null;
}

/** Who may see a message: DM participants who are friends; general-chat messages from yourself or friends. */
export class MessageAccess {
  constructor(private readonly store: MessageStore) {}

  async canAccess(userId: string, msg: MessageAccessRow): Promise<boolean> {
    if (msg.conversation_id) {
      const parts = parseConversationId(msg.conversation_id);
      const other = parts ? otherParticipant(parts, userId) : null;
      return !!other && (await this.store.areFriends(userId, other));
    }
    return msg.sender_id === userId || (await this.store.areFriends(userId, msg.sender_id));
  }
}
