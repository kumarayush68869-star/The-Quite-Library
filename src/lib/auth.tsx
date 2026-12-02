import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { apiRequest, getAuthToken, setAuthToken } from './api';
import type { AuthSessionUser } from './types';

interface AuthContextValue {
  user: AuthSessionUser | null;
  token: string | null;
  loading: boolean;
  needsOwnerSetup: boolean;
  libraryName: string;
  login: (params: {
    email: string;
    password: string;
    mfaCode?: string;
  }) => Promise<{ user?: AuthSessionUser; mfaRequired?: boolean }>;
  setupOwner: (params: {
    email: string;
    fullName: string;
    password: string;
  }) => Promise<AuthSessionUser>;
  register: (params: {
    email: string;
    fullName: string;
    password: string;
  }) => Promise<AuthSessionUser>;
  logout: () => Promise<void>;
  refreshStatus: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthSessionUser | null>(null);
  const [token, setTokenState] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [needsOwnerSetup, setNeedsOwnerSetup] = useState(false);
  const [libraryName, setLibraryName] = useState('LibroFlow Study Library');
  const initializedRef = useRef(false);

  const refreshStatus = useCallback(async () => {
    try {
      const status = await apiRequest<{ needsOwnerSetup: boolean; libraryName: string }>(
        '/api/auth/status'
      );
      setNeedsOwnerSetup(status.needsOwnerSetup);
      if (status.libraryName) setLibraryName(status.libraryName);
      const currentToken = getAuthToken();
      if (currentToken) {
        const me = await apiRequest<{ user: AuthSessionUser }>('/api/auth/me');
        setUser(me.user);
      }
    } catch {
      setUser(null);
      setAuthToken(null);
      setTokenState(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (initializedRef.current) return;
    initializedRef.current = true;
    refreshStatus();
  }, [refreshStatus]);

  useEffect(() => {
    const handleUnauthorized = () => {
      setUser(null);
      setTokenState(null);
      setAuthToken(null);
    };
    window.addEventListener('libroflow-unauthorized', handleUnauthorized);
    return () => window.removeEventListener('libroflow-unauthorized', handleUnauthorized);
  }, []);

  const login = useCallback(
    async (params: { email: string; password: string; mfaCode?: string }) => {
      const res = await apiRequest<{
        token?: string;
        user?: AuthSessionUser;
        mfaRequired?: boolean;
      }>('/api/auth/login', { method: 'POST', body: params });

      if (res.mfaRequired) {
        return { mfaRequired: true };
      }
      if (res.token && res.user) {
        setAuthToken(res.token);
        setTokenState(res.token);
        setUser(res.user);
        setNeedsOwnerSetup(false);
        return { user: res.user };
      }
      throw new Error('Unexpected login response.');
    },
    []
  );

  const setupOwner = useCallback(
    async (params: { email: string; fullName: string; password: string }) => {
      const res = await apiRequest<{ token: string; user: AuthSessionUser }>(
        '/api/auth/setup-owner',
        { method: 'POST', body: params }
      );
      setAuthToken(res.token);
      setTokenState(res.token);
      setUser(res.user);
      setNeedsOwnerSetup(false);
      return res.user;
    },
    []
  );

  const register = useCallback(
    async (params: { email: string; fullName: string; password: string }) => {
      const res = await apiRequest<{ token: string; user: AuthSessionUser }>(
        '/api/auth/register',
        { method: 'POST', body: params }
      );
      setAuthToken(res.token);
      setTokenState(res.token);
      setUser(res.user);
      return res.user;
    },
    []
  );

  const logout = useCallback(async () => {
    try {
      if (getAuthToken()) {
        await apiRequest('/api/auth/logout', { method: 'POST' });
      }
    } catch {
      // ignore network error on logout
    } finally {
      setAuthToken(null);
      setTokenState(null);
      setUser(null);
    }
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        loading,
        needsOwnerSetup,
        libraryName,
        login,
        setupOwner,
        register,
        logout,
        refreshStatus,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
