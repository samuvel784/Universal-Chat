import { createContext, useContext, useState, useEffect, useCallback, useMemo, type ReactNode } from 'react';
import { api, setToken, clearToken } from '../lib/api';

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
}

interface AuthContextValue {
  user: AuthUser | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  login: (idToken: string) => Promise<void>;
  logout: () => Promise<void>;
  refresh: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const refresh = useCallback(async () => {
    try {
      const res = await api.auth.me();
      setUser(res.user as unknown as AuthUser);
    } catch {
      clearToken();
      setUser(null);
    }
  }, []);

  useEffect(() => {
    refresh().finally(() => setIsLoading(false));
  }, [refresh]);

  const login = useCallback(async (idToken: string) => {
    console.debug('[auth] login: credential type=%s length=%d prefix=%s...', typeof idToken, idToken?.length || 0, (idToken || '').slice(0, 20));
    const res = await api.auth.google(idToken);
    console.debug('[auth] login: response OK, token=%s user=%s', res.token ? 'set' : 'MISSING', res.user ? 'received' : 'MISSING');
    setToken(res.token);
    setUser(res.user as unknown as AuthUser);
  }, []);

  const logout = useCallback(async () => {
    try { await api.auth.logout(); } catch { /* ignore */ }
    clearToken();
    setUser(null);
  }, []);

  const value = useMemo(() => ({ user, isLoading, isAuthenticated: !!user, login, logout, refresh }), [user, isLoading, login, logout, refresh]);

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
