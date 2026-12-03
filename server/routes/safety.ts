import { Router } from 'express';
import { asyncHandler, notFound } from '../lib/errors.js';
import { isUuid } from '../lib/validate.js';
import type { RouteContext } from './context.js';

/** /api/reports — a reporter can only ever see their own reports, and only status-level fields. */
export function createReportsRouter(c: RouteContext): Router {
  const r = Router();
  r.post('/', c.limiters.report, asyncHandler(async (req, res) => {
    const report = await c.reports.submit(req.user!.userId, req.body);
    res.status(201).json({ report });
  }));
  r.get('/mine', asyncHandler(async (req, res) => {
    res.json({ reports: await c.reports.mine(req.user!.userId) });
  }));
  return r;
}

/** /api/support — every query is scoped to the authenticated user. */
export function createSupportRouter(c: RouteContext): Router {
  const r = Router();
  r.post('/tickets', c.limiters.supportCreate, asyncHandler(async (req, res) => {
    res.status(201).json({ ticket: await c.support.create(req.user!.userId, req.body) });
  }));
  r.get('/tickets', asyncHandler(async (req, res) => {
    res.json({ tickets: await c.support.list(req.user!.userId) });
  }));
  r.get('/tickets/:id', asyncHandler(async (req, res) => {
    if (!isUuid(req.params.id)) throw notFound('Ticket not found');
    res.json(await c.support.get(req.user!.userId, req.params.id.toLowerCase()));
  }));
  r.post('/tickets/:id/replies', c.limiters.supportReply, asyncHandler(async (req, res) => {
    if (!isUuid(req.params.id)) throw notFound('Ticket not found');
    res.status(201).json({ message: await c.support.reply(req.user!.userId, req.params.id.toLowerCase(), req.body) });
  }));
  return r;
}

export function createPolicyRouter(c: RouteContext): Router {
  const r = Router();
  r.get('/status', asyncHandler(async (req, res) => {
    res.json(await c.policy.status(req.user!.userId));
  }));
  r.post('/accept', c.limiters.policy, asyncHandler(async (req, res) => {
    res.json({ success: true, ...(await c.policy.accept(req.user!.userId, req.body)) });
  }));
  return r;
}

export function createSystemRouter(c: RouteContext): Router {
  const r = Router();
  r.get('/capabilities', asyncHandler(async (_req, res) => {
    res.json({ capabilities: await c.system.capabilities() });
  }));
  /** Server-authoritative reset state. Clients must never use their own clock for this. */
  r.get('/cleanup-status', asyncHandler(async (_req, res) => {
    res.json(await c.system.cleanupStatus());
  }));
  return r;
}
