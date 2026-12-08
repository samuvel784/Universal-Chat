import type {
  AdminAccount, AdminOverview, AdminReport, AdminTicket, BlockedUser, Capabilities, CleanupStatus, ModerationAction, MutedUser, Page, PolicyStatus,
  ReporterReport, Stat, Ticket, TicketMessage,
} from '../types/moderation';

export interface NotificationFeed {
  direct: Array<{
    fromUserId: string;
    displayName: string;
    avatarUrl?: string | null;
    unreadCount: number;
    lastMessageAt: string;
  }>;
  items: Array<{
    id: string;
    kind: 'chat' | 'update' | 'important' | 'security' | 'system';
    title: string;
    body?: string | null;
    url?: string | null;
    createdAt: string;
    readAt?: string | null;
  }>;
  unread: number;
  pushEnabled: boolean;
}

export interface UserProfileData {
  id: string;
  display_name: string;
  avatar_url?: string | null;
  bio?: string | null;
  custom_status?: string | null;
  status?: string | null;
  unique_id?: number | null;
  created_at?: string;
  friendStatus: 'none' | 'pending_sent' | 'pending_received' | 'friends';
  requestId: string | null;
  /** The caller's own choices only; whether someone blocked the caller is never revealed. */
  blockedByMe: boolean;
  mutedByMe: boolean;
}

const API_URL = import.meta.env.VITE_API_URL || '';

function getToken(): string | null {
  try { return localStorage.getItem('chat_token'); } catch { return null; }
}

export function setToken(token: string) {
  try { localStorage.setItem('chat_token', token); } catch { /* storage unavailable; the cookie still works */ }
}

export function clearToken() {
  try { localStorage.removeItem('chat_token'); } catch { /* storage unavailable */ }
}

/**
 * Error thrown for any non-2xx response. `error` / `code` / `status` mirror the server's
 * `{ error, code, details }` body; fields inside `details` (e.g. `nextEditAt`) are hoisted for convenience.
 */
export class ApiRequestError extends Error {
  status = 0;
  code = 'UNKNOWN';
  error = '';
  details?: Record<string, unknown>;
  [extra: string]: unknown;
}

export const isFeatureUnavailable = (err: unknown): boolean => (err as ApiRequestError | undefined)?.code === 'FEATURE_UNAVAILABLE';

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getToken();
  const headers: Record<string, string> = {
    ...(options.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
    ...(options.headers as Record<string, string> || {}),
  };
  if (token) headers['Authorization'] = `Bearer ${token}`;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);
  // A caller-supplied signal (e.g. polling cleanup) must still be honouring the timeout,
  // so both abort sources drive our own controller instead of replacing it.
  const callerSignal = options.signal;
  const onCallerAbort = () => controller.abort();
  if (callerSignal) {
    if (callerSignal.aborted) controller.abort();
    else callerSignal.addEventListener('abort', onCallerAbort, { once: true });
  }
  try {
    const res = await fetch(`${API_URL}${path}`, { ...options, headers, signal: controller.signal });
    if (!res.ok) {
      const body = (await res.json().catch(() => ({}))) as { error?: string; code?: string; details?: Record<string, unknown> };
      const err = new ApiRequestError(body.error || `Request failed (${res.status})`);
      Object.assign(err, body, body.details ?? {});
      err.status = res.status;
      err.code = body.code || 'UNKNOWN';
      err.error = body.error || err.message;
      // The server can require re-acceptance at any time (e.g. the policies changed while the app was open).
      if (res.status === 403 && err.code === 'POLICY_ACCEPTANCE_REQUIRED') window.dispatchEvent(new Event('policy-acceptance-required'));
      throw err;
    }
    return res.json();
  } finally {
    clearTimeout(timeout);
    callerSignal?.removeEventListener('abort', onCallerAbort);
  }
}

const qs = (params: Record<string, string | number | undefined>) => {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== '') p.set(k, String(v));
  const s = p.toString();
  return s ? `?${s}` : '';
};
const json = (method: string, body?: unknown): RequestInit => ({ method, body: body === undefined ? undefined : JSON.stringify(body) });

export const api = {
  auth: {
    google: (idToken: string) =>
      request<{ token: string; user: Record<string, unknown> }>('/api/auth/google', {
        method: 'POST',
        body: JSON.stringify({ idToken }),
      }),
    me: () =>
      request<{ user: Record<string, unknown> }>('/api/auth/me'),
    logout: () =>
      request<{ success: boolean }>('/api/auth/logout', { method: 'POST' }),
    deleteAccount: () =>
      request<{ success: boolean }>('/api/auth/me', { method: 'DELETE' }),
  },
  users: {
    search: (q: string) =>
      request<{ users: Record<string, unknown>[] }>(`/api/users/search?q=${encodeURIComponent(q)}`),
    get: (id: string) =>
      request<UserProfileData>(`/api/users/${encodeURIComponent(id)}`),
    updateProfile: (data: { display_name?: string; bio?: string; custom_status?: string; avatar_url?: string }) =>
      request<{ user: Record<string, unknown> }>('/api/users/me/profile', {
        method: 'PUT',
        body: JSON.stringify(data),
      }),
    editStatus: () =>
      request<{ canEdit: boolean; nextEditAt: string | null; lastEdit: string | null }>('/api/users/me/edit-status'),
    updatePreferences: (data: { hideOnlineStatus: boolean }) =>
      request<{ success: boolean; hideOnlineStatus: boolean }>('/api/users/me/preferences', {
        method: 'PUT',
        body: JSON.stringify(data),
      }),
  },
  friends: {
    sendRequest: (toUserId: string) =>
      request<{ success: boolean; requestId?: string }>('/api/friends/request', {
        method: 'POST',
        body: JSON.stringify({ toUserId }),
      }),
    acceptRequest: (requestId: string) =>
      request<{ success: boolean }>(`/api/friends/requests/${requestId}/accept`, {
        method: 'PUT',
      }),
    rejectRequest: (requestId: string) =>
      request<{ success: boolean }>(`/api/friends/requests/${requestId}/reject`, {
        method: 'PUT',
      }),
    incoming: () =>
      request<{ requests: Record<string, unknown>[] }>('/api/friends/requests/incoming'),
    outgoing: () =>
      request<{ requests: Record<string, unknown>[] }>('/api/friends/requests/outgoing'),
    list: () =>
      request<{ friends: Record<string, unknown>[] }>('/api/friends'),
    remove: (friendId: string) =>
      request<{ success: boolean }>(`/api/friends/${friendId}`, { method: 'DELETE' }),
  },
  messages: {
    list: (limit = 50, before?: number, conversationId?: string, signal?: AbortSignal) =>
      request<{ messages: Record<string, unknown>[] }>(`/api/messages?limit=${limit}${before !== undefined ? `&before=${before}` : ''}${conversationId ? `&conversation_id=${encodeURIComponent(conversationId)}` : ''}`, { signal }),
    send: (msg: Record<string, unknown>) =>
      request<{ message: Record<string, unknown> }>('/api/messages/send', {
        method: 'POST',
        body: JSON.stringify(msg),
      }),
    react: (messageId: string, emoji: string, add: boolean) =>
      request<{ success: boolean }>('/api/messages/reactions', {
        method: 'POST',
        body: JSON.stringify({ message_id: messageId, emoji, add }),
      }),
    edit: (messageId: string, text: string) =>
      request<{ message: Record<string, unknown> }>(`/api/messages/${messageId}`, {
        method: 'PUT',
        body: JSON.stringify({ text }),
      }),
    delete: (messageId: string) =>
      request<{ success: boolean }>(`/api/messages/${messageId}`, { method: 'DELETE' }),
  },
  notifications: {
    sendMessage: (recipientIds: string[]) =>
      request<{ success: boolean; pushed: number }>('/api/notifications/message', {
        method: 'POST',
        body: JSON.stringify({ recipientIds }),
      }),
    markRead: (friendId: string) =>
      request<{ success: boolean }>(`/api/notifications/${friendId}/read`, {
        method: 'PUT',
      }),
    list: () => request<NotificationFeed>('/api/notifications'),
    markAppRead: (id: string) =>
      request<{ success: boolean }>(`/api/notifications/app/${encodeURIComponent(id)}/read`, { method: 'PUT' }),
    markAllRead: () => request<{ success: boolean }>('/api/notifications/read-all', { method: 'PUT' }),
    vapidPublicKey: () =>
      request<{ publicKey: string; configured: boolean }>('/api/notifications/vapid-public-key'),
    subscribe: (subscription: PushSubscriptionJSON) =>
      request<{ success: boolean }>('/api/notifications/subscribe', {
        method: 'POST',
        body: JSON.stringify({ subscription }),
      }),
    unsubscribe: (endpoint: string) =>
      request<{ success: boolean }>('/api/notifications/unsubscribe', {
        method: 'POST',
        body: JSON.stringify({ endpoint }),
      }),
    test: () => request<{ success: boolean; delivered: number }>('/api/notifications/test', { method: 'POST' }),
  },
  presence: {
    heartbeat: () => request<{ success: boolean }>('/api/presence/heartbeat', { method: 'POST' }),
    /** Best-effort call from `pagehide`; keepalive lets it finish while the tab closes. */
    offline: () => request<{ success: boolean }>('/api/presence/offline', { method: 'POST', keepalive: true }),
  },
  blocks: {
    list: () => request<{ blocks: BlockedUser[] }>('/api/blocks'),
    add: (userId: string) => request<{ success: boolean; created: boolean }>('/api/blocks', json('POST', { userId })),
    remove: (userId: string) => request<{ success: boolean }>(`/api/blocks/${encodeURIComponent(userId)}`, json('DELETE')),
  },
  mutes: {
    list: () => request<{ mutes: MutedUser[] }>('/api/mutes'),
    add: (userId: string) => request<{ success: boolean; created: boolean }>('/api/mutes', json('POST', { userId })),
    remove: (userId: string) => request<{ success: boolean }>(`/api/mutes/${encodeURIComponent(userId)}`, json('DELETE')),
  },
  reports: {
    submit: (input: { category: string; details?: string; userId?: string; messageId?: string }) =>
      request<{ report: ReporterReport }>('/api/reports', json('POST', input)),
    mine: () => request<{ reports: ReporterReport[] }>('/api/reports/mine'),
  },
  support: {
    list: () => request<{ tickets: Ticket[] }>('/api/support/tickets'),
    create: (input: { subject: string; category: string; description: string }) => request<{ ticket: Ticket }>('/api/support/tickets', json('POST', input)),
    get: (id: string) => request<{ ticket: Ticket; messages: TicketMessage[] }>(`/api/support/tickets/${encodeURIComponent(id)}`),
    reply: (id: string, body: string) => request<{ message: TicketMessage }>(`/api/support/tickets/${encodeURIComponent(id)}/replies`, json('POST', { body })),
  },
  policy: {
    status: () => request<PolicyStatus>('/api/policy/status'),
    accept: (version: string, acknowledged: string[]) => request<{ success: boolean; acceptedAt: string; version: string }>('/api/policy/accept', json('POST', { version, acknowledged })),
  },
  system: {
    capabilities: () => request<{ capabilities: Capabilities }>('/api/system/capabilities'),
    cleanupStatus: () => request<CleanupStatus>('/api/system/cleanup-status'),
  },
  admin: {
    overview: () => request<AdminOverview>('/api/admin/overview'),
    users: (q: string) => request<{ users: AdminAccount[] }>(`/api/admin/users${qs({ q })}`),
    user: (id: string) => request<{ account: AdminAccount; suspension: Stat<{ reason: string; suspendedAt: string; until: string | null } | null>; history: Stat<ModerationAction[]>; reportsAgainst: Stat<AdminReport[]> }>(`/api/admin/users/${id}`),
    suspend: (id: string, input: { reason: string; durationHours?: number | null; reference?: string }) => request<{ suspension: unknown }>(`/api/admin/users/${id}/suspend`, json('POST', input)),
    reinstate: (id: string, reason: string) => request<{ reinstated: boolean }>(`/api/admin/users/${id}/reinstate`, json('POST', { reason })),
    reports: (f: { status?: string; category?: string; cursor?: string }) => request<Page<AdminReport>>(`/api/admin/reports${qs(f)}`),
    report: (id: string) => request<{ report: AdminReport }>(`/api/admin/reports/${id}`),
    updateReport: (id: string, patch: { status?: string; decision?: string }) => request<{ report: AdminReport }>(`/api/admin/reports/${id}`, json('PATCH', patch)),
    tickets: (f: { status?: string; priority?: string; category?: string; cursor?: string }) => request<Page<AdminTicket>>(`/api/admin/support/tickets${qs(f)}`),
    ticket: (id: string) => request<{ ticket: AdminTicket; messages: TicketMessage[] }>(`/api/admin/support/tickets/${id}`),
    replyTicket: (id: string, body: string, status?: string) => request<{ message: TicketMessage }>(`/api/admin/support/tickets/${id}/replies`, json('POST', { body, status })),
    updateTicket: (id: string, patch: { status?: string; priority?: string; resolutionNote?: string }) => request<{ ticket: AdminTicket }>(`/api/admin/support/tickets/${id}`, json('PATCH', patch)),
    actions: (f: { targetUserId?: string; cursor?: string }) => request<Page<ModerationAction>>(`/api/admin/moderation-actions${qs(f)}`),
    announce: (input: { title: string; body?: string; url?: string; kind?: 'update' | 'important' | 'security' }) => request<{ success: boolean; recipients: number }>('/api/admin/announcements', json('POST', input)),
  },
};
