import { createContext, useContext, useState, useEffect, useCallback, useMemo, type ReactNode } from 'react';
import { api, setToken, clearToken, type ApiRequestError } from '../lib/api';
import { clearChatCache } from '../lib/chatCache';
import { useSafetyStore } from '../store/useSafetyStore';

interface AuthUser {
  id: string;
  google_id: string;
  email: string;
  display_name: string;
  avatar_url: string;
  avatar_color?: string;
  bio: string;
  custom_status?: string;
  status: string;
  unique_id: number | null;
  last_profile_edit: string;
  created_at: string;
  hide_online_status?: boolean;
  /** UI hint only. Every admin API call is authorised again by the server. */
  isAdmin?: boolean;
}

export interface SuspensionNotice {
  until: string | null;
}

interface AuthContextValue {
  user: AuthUser | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  suspension: SuspensionNotice | null;
  login: (idToken: string) => Promise<void>;
  logout: () => Promise<void>;
  refresh: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [suspension, setSuspension] = useState<SuspensionNotice | null>(null);

  const refresh = useCallback(async () => {
    try {
      const res = await api.auth.me();
      setUser(res.user as unknown as AuthUser);
      setSuspension(null);
      // Re-attach this device's existing push subscription to the signed-in account.
      void import('../lib/push').then(({ syncPushSubscription }) => syncPushSubscription()).catch(() => {});
    } catch (err) {
      const e = err as Partial<ApiRequestError>;
      // Only a definite "not signed in" / "suspended" answer drops the session; a network blip must not log people out.
      if (e.status === 401 || e.status === 403 || e.status === 404) {
        if (e.code === 'ACCOUNT_SUSPENDED') setSuspension({ until: (e.until as string | null) ?? null });
        clearToken();
        setUser(null);
      }
    }
  }, []);

  useEffect(() => {
    refresh().finally(() => setIsLoading(false));
  }, [refresh]);

  const login = useCallback(async (idToken: string) => {
    try {
      const res = await api.auth.google(idToken);
      setToken(res.token);
      setUser(res.user as unknown as AuthUser);
      setSuspension(null);
      // A returning user on a device that already granted notification permission should not
      // have to re-enable push: re-attach the existing browser subscription now.
      void import('../lib/push').then(({ syncPushSubscription }) => syncPushSubscription()).catch(() => {});
    } catch (err) {
      const e = err as Partial<ApiRequestError>;
      if (e.code === 'ACCOUNT_SUSPENDED') setSuspension({ until: (e.until as string | null) ?? null });
      throw err;
    }
  }, []);

  const logout = useCallback(async () => {
    // Drop this device's push subscription before the token is cleared so a
    // signed-out (or shared) device stops receiving the account's notifications.
    try { const { detachPushSubscription } = await import('../lib/push'); await detachPushSubscription(); } catch { /* ignore */ }
    try { await api.auth.logout(); } catch { /* ignore */ }
    clearToken();
    useSafetyStore.getState().reset();
    // Signing out removes locally cached chat messages so they don't linger on shared devices.
    try { await clearChatCache(); } catch { /* ignore */ }
    setUser(null);
  }, []);

  const value = useMemo(() => ({ user, isLoading, isAuthenticated: !!user, suspension, login, logout, refresh }), [user, isLoading, suspension, login, logout, refresh]);

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
