import { Router } from 'express';
import { asyncHandler, badRequest, forbidden, notFound } from '../lib/errors.js';
import { bodyObject, intParam, isUuid, reqString, reqUuid } from '../lib/validate.js';
import type { StoredMessage } from '../repositories/types.js';
import { otherParticipant, parseConversationId } from '../services/messageAccess.js';
import { notifyDirectMessage } from '../services/notify.js';
import type { RouteContext } from './context.js';

export const MAX_MESSAGE_LENGTH = 1000;
const CLOCK_SKEW_MS = 5 * 60 * 1000;
const PICTOGRAPHIC_RE = /\p{Extended_Pictographic}/u;
type GraphemeSegmenter = { segment(input: string): Iterable<unknown> };
const SegmenterCtor = (Intl as unknown as {
  Segmenter?: new (locales?: string | string[], options?: { granularity: 'grapheme' }) => GraphemeSegmenter;
}).Segmenter;
const segmenter: GraphemeSegmenter | null =
  typeof SegmenterCtor === 'function' ? new SegmenterCtor(undefined, { granularity: 'grapheme' }) : null;

/** Exactly one emoji: a single grapheme cluster that contains a pictographic character. */
function isSingleEmoji(value: string): boolean {
  if (value.length === 0 || value.length > 16 || !PICTOGRAPHIC_RE.test(value)) return false;
  if (!segmenter) return [...value].length === 1;
  return [...segmenter.segment(value)].length === 1;
}

/** Canonical form of a DM conversation id (sorted, lower-case), matching what the client derives. */
function canonicalConversation(raw: unknown, userId: string) {
  const parts = parseConversationId(raw);
  if (!parts) throw badRequest('Invalid conversation_id', 'INVALID_CONVERSATION');
  const other = otherParticipant(parts, userId);
  if (!other) throw forbidden('Access denied', 'ACCESS_DENIED');
  return { id: [parts.a, parts.b].sort().join('_'), other };
}

/**
 * Text-only messaging. Messages live until the scheduled daily reset (Phase 2);
 * this router performs NO time-based deletion of its own.
 */
export function createMessagesRouter(c: RouteContext): Router {
  const r = Router();

  // Lower bound for reads: the server-recorded time of the last daily reset, once the scheduler has recorded one.
  let sinceCache: { at: number; value: number } | null = null;
  async function readFloor(): Promise<number> {
    if (sinceCache && Date.now() - sinceCache.at < 10_000) return sinceCache.value;
    const s = await c.cleanup.getStatus();
    const value = s.integrated && s.lastResetAt ? Date.parse(s.lastResetAt) : 0;
    sinceCache = { at: Date.now(), value };
    return value;
  }

  const hideBlockedReactions = (m: StoredMessage, hidden: Set<string>): StoredMessage => {
    if (hidden.size === 0) return m;
    const reactions: Record<string, string[]> = {};
    for (const [emoji, users] of Object.entries(m.reactions)) {
      const kept = users.filter((u) => !hidden.has(u));
      if (kept.length) reactions[emoji] = kept;
    }
    return { ...m, reactions };
  };

  r.get('/', asyncHandler(async (req, res) => {
    const userId = req.user!.userId;
    const limit = intParam(req.query.limit, 'limit', { def: 50, min: 1, max: 200 });
    const before = intParam(req.query.before, 'before', { def: Date.now() + 1, min: 0, max: Number.MAX_SAFE_INTEGER });
    const since = await readFloor();
    const blocks = await c.relationships.blockedIds(userId);
    const hidden = new Set([...blocks.blockedByMe, ...blocks.blockedMe]);

    let rows: StoredMessage[];
    if (req.query.conversation_id !== undefined && req.query.conversation_id !== '') {
      const conv = canonicalConversation(req.query.conversation_id, userId);
      if (!(await c.messageStore.areFriends(userId, conv.other))) throw forbidden('Access denied', 'ACCESS_DENIED');
      if (hidden.has(conv.other)) throw forbidden('Access denied', 'ACCESS_DENIED');
      rows = await c.messageStore.listConversation(conv.id, before, since, limit);
    } else {
      rows = await c.messageStore.listGeneral(userId, before, since, limit, blocks.blockedByMe);
    }
    res.json({ messages: rows.map((m) => hideBlockedReactions(m, hidden)) });
  }));

  r.post('/send', c.limiters.send, asyncHandler(async (req, res) => {
    const userId = req.user!.userId;
    const body = bodyObject(req.body);
    const id = reqUuid(body.id, 'id');
    const text = reqString(body.text, 'text', { max: MAX_MESSAGE_LENGTH, multiline: true });
    const replyTo = body.reply_to_id == null || body.reply_to_id === '' ? null : reqUuid(body.reply_to_id, 'reply_to_id');
    let conversationId: string | null = null;
    let dmPeerId: string | null = null;

    if (body.conversation_id != null && body.conversation_id !== '') {
      const conv = canonicalConversation(body.conversation_id, userId);
      if (!(await c.messageStore.areFriends(userId, conv.other))) throw forbidden('Access denied - not friends', 'NOT_FRIENDS');
      await c.relationships.assertCanMessage(userId, conv.other);
      conversationId = conv.id;
      dmPeerId = conv.other;
    }

    if (replyTo) {
      const target = await c.messageStore.getForAccess(replyTo);
      if (!target || target.conversation_id !== conversationId || !(await c.access.canAccess(userId, target))) {
        throw badRequest('You can’t reply to that message', 'INVALID_REPLY');
      }
    }

    // Server time is authoritative; a client timestamp is only honoured when it is plausible.
    const now = Date.now();
    const claimed = typeof body.created_at === 'number' ? body.created_at : NaN;
    const createdAt = Number.isFinite(claimed) && Math.abs(claimed - now) <= CLOCK_SKEW_MS ? Math.floor(claimed) : now;

    const message = await c.messageStore.insert({ id, senderId: userId, text, replyToId: replyTo, conversationId, createdAt });
    if (!message) { res.json({ message: null, duplicate: true }); return; }

    // Direct messages notify the recipient server-side, so push and unread badges do not
    // depend on the sender's browser staying open after the message is stored. This is
    // awaited because a Vercel function may be frozen once the response is sent.
    if (dmPeerId) await notifyDirectMessage(c.pool, c.relationships, userId, [dmPeerId]).catch(() => {});

    res.json({ message, duplicate: false });
  }));

  r.post('/reactions', c.limiters.react, asyncHandler(async (req, res) => {
    const userId = req.user!.userId;
    const body = bodyObject(req.body);
    const messageId = reqUuid(body.message_id, 'message_id');
    const emoji = typeof body.emoji === 'string' ? body.emoji : '';
    if (!isSingleEmoji(emoji)) throw badRequest('emoji must be a single emoji', 'VALIDATION_ERROR', { field: 'emoji' });
    if (typeof body.add !== 'boolean') throw badRequest('add must be true or false', 'VALIDATION_ERROR', { field: 'add' });

    const msg = await c.messageStore.getForAccess(messageId);
    // Identical 404 for "missing" and "not yours to see" (IDOR protection).
    if (!msg || !(await c.access.canAccess(userId, msg)) || (msg.sender_id !== userId && (await c.relationships.hasBlockEitherWay(userId, msg.sender_id)))) {
      throw notFound('Message not found');
    }
    await c.messageStore.setReaction(messageId, userId, emoji, body.add);
    res.json({ success: true });
  }));

  r.put('/:id', asyncHandler(async (req, res) => {
    if (!isUuid(req.params.id)) throw notFound('Message not found or not authorized');
    const text = reqString(bodyObject(req.body).text, 'text', { max: MAX_MESSAGE_LENGTH, multiline: true });
    const updated = await c.messageStore.updateText(req.params.id.toLowerCase(), req.user!.userId, text, Date.now());
    if (!updated) throw notFound('Message not found or not authorized');
    res.json({ message: updated });
  }));

  r.delete('/:id', asyncHandler(async (req, res) => {
    if (!isUuid(req.params.id)) throw notFound('Message not found or not authorized');
    const ok = await c.messageStore.delete(req.params.id.toLowerCase(), req.user!.userId);
    if (!ok) throw notFound('Message not found or not authorized');
    res.json({ success: true });
  }));

  return r;
}

