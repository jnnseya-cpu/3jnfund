
'use client';
import {
  createContext,
  useContext,
  useEffect,
  useState,
  useMemo,
} from 'react';

import type { UserCredential, UserInfo } from 'firebase/auth';
import type { User as AppUser, UserRole } from '@/lib/types';
import { nanoid } from 'nanoid';

interface AuthContextValue {
  user: AppUser | null;
  loading: boolean;
  error: Error | null;
  login: (email: string, pass: string) => Promise<UserCredential>;
  signup: (email: string, pass: string, userInfo: Partial<UserInfo> & { role: UserRole }) => Promise<UserCredential>;
  logout: () => Promise<void>;
  resetPassword: (email: string) => Promise<void>;
  refreshUser: () => Promise<void>;
}

const mockUser: AppUser = {
    id: 'mock-user-id',
    uid: 'mock-user-id',
    email: 'guest@example.com',
    name: 'Guest User',
    displayName: 'Guest User',
    role: 'Investor',
    kycStatus: 'passed',
    payoutBlocked: false,
    stripe_onboard_status: 'completed',
    stripeAccountId: `acct_mock`,
    stripeConnected: true,
} as unknown as AppUser;

const AuthContext = createContext<AuthContextValue>({
  user: mockUser,
  loading: false,
  error: null,
  login: async () => ({ user: mockUser } as unknown as UserCredential),
  signup: async () => ({ user: mockUser } as unknown as UserCredential),
  logout: async () => {},
  resetPassword: async () => {},
  refreshUser: async () => {},
});

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AppUser | null>(mockUser);
  const [loading, setLoading] = useState(false);

  const value = useMemo(() => ({
    user,
    loading,
    error: null,
    login: async () => {
        setUser(mockUser);
        return { user: mockUser } as unknown as UserCredential;
    },
    signup: async (email: string, pass: string, userInfo: Partial<UserInfo> & { role: UserRole }) => {
        const newUser = { ...mockUser, role: userInfo.role, name: userInfo.displayName, displayName: userInfo.displayName, email: email, id: nanoid(), uid: nanoid() } as unknown as AppUser;
        setUser(newUser);
        return { user: newUser } as unknown as UserCredential;
    },
    logout: async () => {
        setUser(null);
    },
    resetPassword: async () => {},
    refreshUser: async () => {},
  }), [user, loading]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export const useAuth = () => {
  return useContext(AuthContext);
};
