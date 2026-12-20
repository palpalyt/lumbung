// Who is logged in. On page load we try /auth/refresh: if the httpOnly cookie is still valid,
// the user stays logged in after a reload even though the access token was only in memory.
import { useQueryClient } from '@tanstack/react-query';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { api, refreshSession, setAccessToken, setSessionExpiredHandler } from '../../lib/api';
import type { Session, SessionUser } from '../../lib/types';

type AuthState = { status: 'loading' } | { status: 'anonymous' } | { status: 'authenticated'; user: SessionUser };

interface AuthContextValue {
  state: AuthState;
  startSession: (session: Session) => void;
  logout: () => Promise<void>;
  updateUser: (changes: Partial<SessionUser>) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [state, setState] = useState<AuthState>({ status: 'loading' });

  useEffect(() => {
    setSessionExpiredHandler(() => {
      queryClient.clear();
      setState({ status: 'anonymous' });
    });
    void refreshSession().then((session) => {
      setState(session ? { status: 'authenticated', user: session.user } : { status: 'anonymous' });
    });
  }, [queryClient]);

  const startSession = useCallback((session: Session) => {
    setAccessToken(session.accessToken);
    setState({ status: 'authenticated', user: session.user });
  }, []);

  const logout = useCallback(async () => {
    await api('/auth/logout', { method: 'POST' }).catch(() => undefined);
    setAccessToken(null);
    queryClient.clear();
    setState({ status: 'anonymous' });
  }, [queryClient]);

  const updateUser = useCallback((changes: Partial<SessionUser>) => {
    setState((current) => (current.status === 'authenticated' ? { ...current, user: { ...current.user, ...changes } } : current));
  }, []);

  const value = useMemo(() => ({ state, startSession, logout, updateUser }), [state, startSession, logout, updateUser]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used inside AuthProvider');
  return context;
}

/** The logged-in user. Only call this inside pages that sit behind RequireAuth. */
export function useCurrentUser(): SessionUser {
  const { state } = useAuth();
  if (state.status !== 'authenticated') throw new Error('useCurrentUser needs a logged-in user');
  return state.user;
}
