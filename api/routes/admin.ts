import { Router } from 'express';
import { asyncHandler, notFound } from '../lib/errors.js';
import { isUuid } from '../lib/validate.js';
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
  return r;
}
