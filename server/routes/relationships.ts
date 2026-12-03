import { Router } from 'express';
import { asyncHandler, notFound } from '../lib/errors.js';
import { bodyObject, isUuid, reqUuid } from '../lib/validate.js';
import type { RelationshipEntry } from '../repositories/types.js';
import type { RouteContext } from './context.js';

const view = (e: RelationshipEntry, key: 'blockedAt' | 'mutedAt') => ({
  userId: e.id, displayName: e.displayName, avatarUrl: e.avatarUrl, uniqueId: e.uniqueId, [key]: e.createdAt,
});

/** /api/blocks — requires auth (applied by the app). Blocks are enforced by the message, friend and notification routes. */
export function createBlocksRouter(c: RouteContext): Router {
  const r = Router();
  r.get('/', asyncHandler(async (req, res) => {
    const entries = await c.relationships.listBlocks(req.user!.userId);
    res.json({ blocks: entries.map((e) => view(e, 'blockedAt')) });
  }));
  r.post('/', c.limiters.relationship, asyncHandler(async (req, res) => {
    const targetId = reqUuid(bodyObject(req.body).userId, 'userId');
    const { created } = await c.relationships.block(req.user!.userId, targetId);
    res.status(created ? 201 : 200).json({ success: true, created });
  }));
  r.delete('/:userId', c.limiters.relationship, asyncHandler(async (req, res) => {
    if (!isUuid(req.params.userId)) throw notFound('Block not found');
    const removed = await c.relationships.unblock(req.user!.userId, req.params.userId.toLowerCase());
    if (!removed) throw notFound('Block not found');
    res.json({ success: true });
  }));
  return r;
}

/** /api/mutes — mute suppresses notifications only; messages stay readable and friendships untouched. */
export function createMutesRouter(c: RouteContext): Router {
  const r = Router();
  r.get('/', asyncHandler(async (req, res) => {
    const entries = await c.relationships.listMutes(req.user!.userId);
    res.json({ mutes: entries.map((e) => view(e, 'mutedAt')) });
  }));
  r.post('/', c.limiters.relationship, asyncHandler(async (req, res) => {
    const targetId = reqUuid(bodyObject(req.body).userId, 'userId');
    const { created } = await c.relationships.mute(req.user!.userId, targetId);
    res.status(created ? 201 : 200).json({ success: true, created });
  }));
  r.delete('/:userId', c.limiters.relationship, asyncHandler(async (req, res) => {
    if (!isUuid(req.params.userId)) throw notFound('Mute not found');
    const removed = await c.relationships.unmute(req.user!.userId, req.params.userId.toLowerCase());
    if (!removed) throw notFound('Mute not found');
    res.json({ success: true });
  }));
  return r;
}
