import { Router } from 'express';
import { asyncHandler, badRequest, notFound } from '../lib/errors.js';
import { bodyObject, isUuid, optString } from '../lib/validate.js';
import { notifyUsers } from '../services/notify.js';
import type { RouteContext } from './context.js';

const id = (v: string, what: string) => {
  if (!isUuid(v)) throw notFound(`${what} not found`);
  return v.toLowerCase();
};

/**
 * /api/admin — mounted behind requireAuth + active-account + the server-side admin gate.
 * Every mutating call is audited inside the repository transaction; if the audit write
 * cannot happen (table missing) the action fails and nothing changes.
 */
export function createAdminRouter(c: RouteContext): Router {
  const r = Router();
  const adminId = (req: Express.Request) => (req as { user?: { userId: string } }).user!.userId;

  r.get('/overview', asyncHandler(async (_req, res) => { res.json(await c.admin.overview()); }));

  r.get('/system', asyncHandler(async (_req, res) => {
    res.json({ capabilities: await c.system.capabilities(true), schema: await c.schemaCheck() });
  }));

  r.get('/users', asyncHandler(async (req, res) => { res.json({ users: await c.admin.searchUsers(req.query.q) }); }));
  r.get('/users/:id', asyncHandler(async (req, res) => { res.json(await c.admin.userDetail(id(req.params.id, 'User'))); }));
  r.post('/users/:id/suspend', asyncHandler(async (req, res) => {
    const target = id(req.params.id, 'User');
    const suspension = await c.admin.suspend(adminId(req), target, req.body);
    c.forgetSuspension(target);
    res.status(201).json({ suspension });
  }));
  r.post('/users/:id/reinstate', asyncHandler(async (req, res) => {
    const target = id(req.params.id, 'User');
    const result = await c.admin.reinstate(adminId(req), target, req.body);
    c.forgetSuspension(target);
    res.json(result);
  }));

  r.get('/reports', asyncHandler(async (req, res) => { res.json(await c.admin.listReports(req.query)); }));
  r.get('/reports/:id', asyncHandler(async (req, res) => { res.json({ report: await c.admin.getReport(id(req.params.id, 'Report')) }); }));
  r.patch('/reports/:id', asyncHandler(async (req, res) => {
    res.json({ report: await c.admin.updateReport(adminId(req), id(req.params.id, 'Report'), req.body) });
  }));

  r.get('/support/tickets', asyncHandler(async (req, res) => { res.json(await c.admin.listTickets(req.query)); }));
  r.get('/support/tickets/:id', asyncHandler(async (req, res) => { res.json(await c.admin.getTicket(id(req.params.id, 'Ticket'))); }));
  r.post('/support/tickets/:id/replies', asyncHandler(async (req, res) => {
    res.status(201).json({ message: await c.admin.replyToTicket(adminId(req), id(req.params.id, 'Ticket'), req.body) });
  }));
  r.patch('/support/tickets/:id', asyncHandler(async (req, res) => {
    res.json({ ticket: await c.admin.updateTicket(adminId(req), id(req.params.id, 'Ticket'), req.body) });
  }));

  r.get('/moderation-actions', asyncHandler(async (req, res) => { res.json(await c.admin.listActions(req.query)); }));

  /**
   * Send a product update / important notice to every account. It lands in the
   * in-app notification centre and, when configured, as a Web Push message.
   */
  r.post('/announcements', asyncHandler(async (req, res) => {
    const body = bodyObject(req.body);
    const title = optString(body.title, 'title', { max: 160 });
    if (!title) throw badRequest('title is required', 'VALIDATION_ERROR', { field: 'title' });
    const message = optString(body.body, 'body', { max: 1000 }) ?? '';
    const url = optString(body.url, 'url', { max: 500 });
    if (url && !url.startsWith('/')) throw badRequest('url must be an in-app path', 'VALIDATION_ERROR', { field: 'url' });
    const kind = body.kind === 'important' || body.kind === 'security' || body.kind === 'update' ? body.kind : 'update';

    const { rows } = await c.pool.query<{ id: string }>('SELECT id FROM users');
    await notifyUsers(c.pool, rows.map((u) => u.id), { kind, title, body: message, url: url ?? '/settings/notifications' });
    res.status(201).json({ success: true, recipients: rows.length });
  }));

  return r;
}
