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
  /** Signs in, or returns a challenge when the account also needs a code from its authenticator app. */
  login: (email: string, password: string, humanToken?: string) => Promise<AppUser | { challenge: string }>;
  /** Second sign-in step: the code from the authenticator app, or a recovery code. */
  verifySecondStep: (challenge: string, code: string) => Promise<AppUser>;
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

  // Back/forward can show a page from the browser's cache with an old sign-in state: check it again.
  useEffect(() => {
    const onShow = (e: PageTransitionEvent) => {
      if (e.persisted) void refreshUser();
    };
    window.addEventListener('pageshow', onShow);
    return () => window.removeEventListener('pageshow', onShow);
  }, [refreshUser]);

  const login = useCallback(async (email: string, password: string, humanToken?: string) => {
    const res = await apiRequest<{ user?: AppUser; twoFactorRequired?: boolean; challenge?: string }>('/auth/login', { method: 'POST', body: { email, password, humanToken } });
    if (res.twoFactorRequired && res.challenge) return { challenge: res.challenge };
    setUser(res.user!);
    return res.user!;
  }, []);

  const verifySecondStep = useCallback(async (challenge: string, code: string) => {
    const res = await apiRequest<{ user: AppUser }>('/auth/2fa/verify', { method: 'POST', body: { challenge, code } });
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
    () => ({ user, loading, login, verifySecondStep, signup, logout, refreshUser, setUser }),
    [user, loading, login, verifySecondStep, signup, logout, refreshUser]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>.');
  return ctx;
}
