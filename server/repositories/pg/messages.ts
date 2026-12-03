import type { MessageAccessRow, MessageStore, StoredMessage } from '../types.js';
import type { Db } from './helpers.js';

const SELECT_MESSAGE = `
  SELECT m.id, m.sender_id, m.text, m.reply_to_id, m.conversation_id, m.created_at, m.edited_at,
         u.display_name AS sender_name, COALESCE(u.avatar_url, '') AS sender_avatar_url,
         COALESCE(u.avatar_color, '#6366F1') AS sender_avatar_color,
         COALESCE(
           (SELECT jsonb_object_agg(r.emoji, r.users)
              FROM (SELECT mr.emoji, jsonb_agg(mr.user_id) AS users
                      FROM message_reactions mr WHERE mr.message_id = m.id GROUP BY mr.emoji) r),
           '{}'::jsonb) AS reactions
    FROM messages m JOIN users u ON u.id = m.sender_id`;

type Row = Omit<StoredMessage, 'created_at' | 'edited_at'> & { created_at: string | number; edited_at: string | number | null };

// BIGINT columns arrive as strings from node-postgres.
const toMessage = (r: Row): StoredMessage => ({
  ...r,
  created_at: Number(r.created_at),
  edited_at: r.edited_at == null ? null : Number(r.edited_at),
  reactions: r.reactions ?? {},
});

/** Postgres access for the existing `messages` / `message_reactions` tables. Text only. */
export class PgMessageStore implements MessageStore {
  constructor(private readonly pool: Db) {}

  async areFriends(a: string, b: string): Promise<boolean> {
    const { rows } = await this.pool.query('SELECT 1 FROM friends WHERE user_id = $1 AND friend_id = $2', [a, b]);
    return rows.length > 0;
  }

  async listConversation(conversationId: string, before: number, since: number, limit: number): Promise<StoredMessage[]> {
    const { rows } = await this.pool.query<Row>(
      `${SELECT_MESSAGE}
        WHERE m.created_at < $1 AND m.created_at > $2 AND m.conversation_id = $3
        ORDER BY m.created_at DESC LIMIT $4`,
      [before, since, conversationId, limit],
    );
    return rows.reverse().map(toMessage);
  }

  async listGeneral(userId: string, before: number, since: number, limit: number, excludeSenderIds: string[]): Promise<StoredMessage[]> {
    const { rows } = await this.pool.query<Row>(
      `${SELECT_MESSAGE}
        WHERE m.created_at < $1 AND m.created_at > $2 AND m.conversation_id IS NULL
          AND (m.sender_id = $3 OR EXISTS (SELECT 1 FROM friends f WHERE f.user_id = $3 AND f.friend_id = m.sender_id))
          AND NOT (m.sender_id = ANY($5::uuid[]))
        ORDER BY m.created_at DESC LIMIT $4`,
      [before, since, userId, limit, excludeSenderIds],
    );
    return rows.reverse().map(toMessage);
  }

  async insert(msg: { id: string; senderId: string; text: string; replyToId: string | null; conversationId: string | null; createdAt: number }): Promise<StoredMessage | null> {
    const inserted = await this.pool.query<{ id: string }>(
      `INSERT INTO messages (id, sender_id, text, reply_to_id, conversation_id, created_at)
       VALUES ($1, $2, $3, $4, $5, $6) ON CONFLICT (id) DO NOTHING RETURNING id`,
      [msg.id, msg.senderId, msg.text, msg.replyToId, msg.conversationId, msg.createdAt],
    );
    if (inserted.rows.length === 0) return null;
    const { rows } = await this.pool.query<Row>(`${SELECT_MESSAGE} WHERE m.id = $1`, [msg.id]);
    return rows[0] ? toMessage(rows[0]) : null;
  }

  async updateText(id: string, senderId: string, text: string, editedAt: number) {
    const { rows } = await this.pool.query<{ id: string; text: string; edited_at: string }>(
      'UPDATE messages SET text = $1, edited_at = $2 WHERE id = $3 AND sender_id = $4 RETURNING id, text, edited_at',
      [text, editedAt, id, senderId],
    );
    return rows[0] ? { id: rows[0].id, text: rows[0].text, edited_at: Number(rows[0].edited_at) } : null;
  }

  async delete(id: string, senderId: string): Promise<boolean> {
    const r = await this.pool.query('DELETE FROM messages WHERE id = $1 AND sender_id = $2', [id, senderId]);
    return (r.rowCount ?? 0) > 0;
  }

  async getForAccess(id: string): Promise<MessageAccessRow | null> {
    const { rows } = await this.pool.query<{ id: string; sender_id: string; text: string; conversation_id: string | null; created_at: string }>(
      'SELECT id, sender_id, text, conversation_id, created_at FROM messages WHERE id = $1',
      [id],
    );
    return rows[0] ? { ...rows[0], created_at: Number(rows[0].created_at) } : null;
  }

  async setReaction(messageId: string, userId: string, emoji: string, add: boolean): Promise<void> {
    if (add) {
      await this.pool.query(
        'INSERT INTO message_reactions (message_id, user_id, emoji) VALUES ($1, $2, $3) ON CONFLICT (message_id, user_id, emoji) DO NOTHING',
        [messageId, userId, emoji],
      );
    } else {
      await this.pool.query('DELETE FROM message_reactions WHERE message_id = $1 AND user_id = $2 AND emoji = $3', [messageId, userId, emoji]);
    }
  }
}
