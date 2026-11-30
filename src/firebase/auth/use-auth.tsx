
'use client';
import {
  createContext,
  useContext,
  useEffect,
  useState,
  useMemo,
  useCallback,
} from 'react';
import type { User as AppUser, UserRole } from '@/lib/types';
import { useRouter } from 'next/navigation';

/**
 * @fileOverview Sandbox Auth Provider.
 * Manages local identity nodes for the Intelligence OS development cycle.
 */

interface AuthContextValue {
  user: AppUser | null;
  loading: boolean;
  setUser: (user: AppUser | null) => void;
  logout: () => void;
  refreshUser: () => Promise<void>;
  signup: (email: string, pass: string, info: any) => Promise<any>;
  login: (email: string, pass: string) => Promise<any>;
}

const AuthContext = createContext<AuthContextValue>({
  user: null,
  loading: false,
  setUser: () => {},
  logout: () => {},
  refreshUser: async () => {},
  signup: async () => {},
  login: async () => {},
});

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, _setUser] = useState<AppUser | null>(null);
  const [loading, setLoading] = useState(true);
  const router = useRouter();

  useEffect(() => {
    // Session Ingestion Node
    const storedUser = typeof window !== 'undefined' ? localStorage.getItem('appUser') : null;
    if (storedUser) {
      try {
        _setUser(JSON.parse(storedUser));
      } catch (e) {
        localStorage.removeItem('appUser');
      }
    }
    setLoading(false);
  }, []);

  const setUser = useCallback((newUser: AppUser | null) => {
    _setUser(newUser);
    if (newUser) {
      localStorage.setItem('appUser', JSON.stringify(newUser));
    } else {
      localStorage.removeItem('appUser');
    }
  }, []);

  const logout = useCallback(() => {
    // Immediate Session Purge
    localStorage.removeItem('appUser');
    _setUser(null);
    router.push('/login');
  }, [router]);

  const value = useMemo(() => ({
    user,
    loading,
    setUser,
    logout,
    refreshUser: async () => {
        // Mock refresh: persists current state
        console.log("OS_AUTH: Refreshing identity node telemetry.");
    },
    signup: async (e: string, p: string, info: any) => {
        const mock: AppUser = { 
            id: `node_${info.role.toLowerCase()}_${Date.now()}`, 
            uid: `node_${info.role.toLowerCase()}_${Date.now()}`, 
            email: e, 
            name: info.displayName, 
            displayName: info.displayName,
            role: info.role, 
            accountStatus: 'ACTIVE', 
            profileStatus: 'COMPLETE', 
            kycStatus: 'APPROVED', 
            wallet: { totalAcuBalance: 5000, paidAcuBalance: 4000, promoAcuBalance: 1000 }, 
            stripeConnectStatus: 'NOT_STARTED', 
            stripeConnectedAccountId: null 
        };
        setUser(mock);
        return { user: mock };
    },
    login: async (e: string) => {
        const mock: AppUser = { 
            id: 'node_sandbox_001', 
            uid: 'node_sandbox_001', 
            email: e, 
            name: 'Sandbox Node', 
            displayName: 'Sandbox Node',
            role: 'INVESTOR', 
            accountStatus: 'ACTIVE', 
            profileStatus: 'COMPLETE', 
            kycStatus: 'APPROVED', 
            wallet: { totalAcuBalance: 1000, paidAcuBalance: 500, promoAcuBalance: 500 }, 
            stripeConnectStatus: 'NOT_STARTED', 
            stripeConnectedAccountId: null 
        };
        setUser(mock);
        return { user: mock };
    }
  }), [user, loading, setUser, logout]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);
