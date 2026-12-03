'use client';
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import type { User as AppUser, UserRole } from '@3jn/shared/types';
import { apiRequest } from '@/lib/api-client';

export interface SignupInfo {
  name?: string;
  displayName?: string;
  role: UserRole;
  country?: string;
  phone?: string;
  /** The answer from the "I am human" check, when the site has one. */
  humanToken?: string;
}

interface AuthContextValue {
  user: AppUser | null;
  loading: boolean;
  login: (email: string, password: string, humanToken?: string) => Promise<AppUser>;
  signup: (email: string, password: string, info: SignupInfo) => Promise<AppUser>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
  /** Replaces the cached user (e.g. after a profile update returned a new copy). */
  setUser: (user: AppUser | null) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AppUser | null>(null);
  const [loading, setLoading] = useState(true);
  const router = useRouter();

  const refreshUser = useCallback(async () => {
    try {
      const res = await apiRequest<{ user: AppUser | null }>('/auth/me');
      setUser(res.user);
    } catch {
      setUser(null);
    }
  }, []);

  useEffect(() => {
    refreshUser().finally(() => setLoading(false));
  }, [refreshUser]);

  const login = useCallback(async (email: string, password: string, humanToken?: string) => {
    const res = await apiRequest<{ user: AppUser }>('/auth/login', { method: 'POST', body: { email, password, humanToken } });
    setUser(res.user);
    return res.user;
  }, []);

  const signup = useCallback(async (email: string, password: string, info: SignupInfo) => {
    const res = await apiRequest<{ user: AppUser }>('/auth/signup', {
      method: 'POST',
      body: {
        email,
        password,
        name: info.name ?? info.displayName,
        role: info.role,
        country: info.country,
        phone: info.phone,
        humanToken: info.humanToken,
      },
    });
    setUser(res.user);
    return res.user;
  }, []);

  const logout = useCallback(async () => {
    try {
      await apiRequest('/auth/logout', { method: 'POST' });
    } finally {
      setUser(null);
      router.push('/');
      router.refresh();
    }
  }, [router]);

  const value = useMemo(
    () => ({ user, loading, login, signup, logout, refreshUser, setUser }),
    [user, loading, login, signup, logout, refreshUser]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>.');
  return ctx;
}
