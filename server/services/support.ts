import { randomInt } from 'node:crypto';
import { ApiError, conflict, notFound } from '../lib/errors.js';
import { bodyObject, oneOf, reqString } from '../lib/validate.js';
import type { SupportRepository, TicketMessage, TicketRecord } from '../repositories/types.js';
import { OPEN_TICKET_STATUSES, TICKET_CATEGORIES } from '../repositories/types.js';

export const MAX_OPEN_TICKETS = 5;
export const MAX_USER_REPLIES = 30;

const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // no look-alike characters

export function generateReference(now = new Date()): string {
  const d = now.toISOString().slice(0, 10).replace(/-/g, '');
  let suffix = '';
  for (let i = 0; i < 6; i++) suffix += ALPHABET[randomInt(ALPHABET.length)];
  return `UC-${d}-${suffix}`;
}

export interface TicketView {
  id: string;
  reference: string;
  subject: string;
  category: TicketRecord['category'];
  description: string;
  priority: TicketRecord['priority'];
  status: TicketRecord['status'];
  resolutionNote: string | null;
  resolvedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export const toTicketView = (t: TicketRecord): TicketView => ({
  id: t.id, reference: t.reference, subject: t.subject, category: t.category, description: t.description, priority: t.priority,
  status: t.status, resolutionNote: t.resolutionNote, resolvedAt: t.resolvedAt, createdAt: t.createdAt, updatedAt: t.updatedAt,
});

const isUniqueViolation = (err: unknown) => (err as { code?: string })?.code === '23505';

export class SupportService {
  constructor(private readonly repo: SupportRepository) {}

  async create(userId: string, rawBody: unknown): Promise<TicketView> {
    const body = bodyObject(rawBody);
    const subject = reqString(body.subject, 'subject', { min: 3, max: 120 });
    const category = oneOf(body.category, 'category', TICKET_CATEGORIES);
    const description = reqString(body.description, 'description', { min: 10, max: 4000, multiline: true });
    if ((await this.repo.countOpenForUser(userId)) >= MAX_OPEN_TICKETS) {
      throw new ApiError(429, 'TICKET_LIMIT', `You have ${MAX_OPEN_TICKETS} open tickets. Please wait for a response or close one before opening another.`);
    }
    const priority = category === 'safety' ? 'high' : 'normal';
    for (let attempt = 0; attempt < 4; attempt++) {
      try {
        return toTicketView(await this.repo.createTicket({ reference: generateReference(), userId, subject, category, description, priority }));
      } catch (err) {
        if (!isUniqueViolation(err)) throw err;
      }
    }
    throw new ApiError(500, 'REFERENCE_COLLISION', 'Could not create a ticket reference. Please try again.');
  }

  async list(userId: string): Promise<TicketView[]> {
    return (await this.repo.listForUser(userId, 50)).map(toTicketView);
  }

  /** Same 404 for "missing" and "someone else's" so ids can't be probed. */
  async get(userId: string, ticketId: string): Promise<{ ticket: TicketView; messages: TicketMessage[] }> {
    const found = await this.repo.getForUser(ticketId, userId);
    if (!found) throw notFound('Ticket not found');
    return { ticket: toTicketView(found.ticket), messages: found.messages };
  }

  async reply(userId: string, ticketId: string, rawBody: unknown): Promise<TicketMessage> {
    const body = reqString(bodyObject(rawBody).body, 'body', { min: 1, max: 2000, multiline: true });
    const found = await this.repo.getForUser(ticketId, userId);
    if (!found) throw notFound('Ticket not found');
    if (!OPEN_TICKET_STATUSES.includes(found.ticket.status)) throw conflict('This ticket is closed. Please open a new ticket if you still need help.', 'TICKET_CLOSED');
    if ((await this.repo.countUserMessages(ticketId)) >= MAX_USER_REPLIES) throw new ApiError(429, 'REPLY_LIMIT', 'This ticket has reached its reply limit. Please wait for a response.');
    const msg = await this.repo.addUserMessage(ticketId, userId, body);
    if (!msg) throw conflict('This ticket is closed.', 'TICKET_CLOSED');
    return msg;
  }
}
