const API_URL = import.meta.env.VITE_API_URL || '';

const mode = import.meta.env.DEV ? 'development' : 'production';
console.debug(`[api] mode=${mode} origin=${window.location.origin} baseUrl=${API_URL || '(same-origin)'}`);

function getToken(): string | null {
  try { return localStorage.getItem('chat_token'); } catch { return null; }
}

export function setToken(token: string) {
  localStorage.setItem('chat_token', token);
}

export function clearToken() {
  localStorage.removeItem('chat_token');
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> || {}),
  };
  if (token) headers['Authorization'] = `Bearer ${token}`;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);
  try {
    const url = `${API_URL}${path}`;
    const res = await fetch(url, { ...options, headers, signal: options.signal || controller.signal });
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      console.debug(`[api] ${options.method || 'GET'} ${path} → ${res.status}`);
      throw { status: res.status, ...body };
    }
    return res.json();
  } finally {
    clearTimeout(timeout);
  }
}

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
      request<Record<string, unknown>>(`/api/users/${encodeURIComponent(id)}`),
    updateProfile: (data: { display_name?: string; bio?: string; custom_status?: string; avatar_url?: string }) =>
      request<{ user: Record<string, unknown> }>('/api/users/me/profile', {
        method: 'PUT',
        body: JSON.stringify(data),
      }),
    editStatus: () =>
      request<{ canEdit: boolean; nextEditAt: string; lastEdit: string }>('/api/users/me/edit-status'),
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
    report: (messageId: string, reason: string) =>
      request<{ success: boolean }>('/api/messages/reports', {
        method: 'POST',
        body: JSON.stringify({ message_id: messageId, reason }),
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
      request<{ success: boolean }>('/api/notifications/message', {
        method: 'POST',
        body: JSON.stringify({ recipientIds }),
      }),
    markRead: (friendId: string) =>
      request<{ success: boolean }>(`/api/notifications/${friendId}/read`, {
        method: 'PUT',
      }),
  },
};
