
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
import { nanoid } from 'nanoid';
import { useRouter } from 'next/navigation';

interface AuthContextValue {
  user: AppUser | null;
  loading: boolean;
  setUser: (user: AppUser | null) => void;
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue>({
  user: null,
  loading: true,
  setUser: () => {},
  logout: () => {},
});

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, _setUser] = useState<AppUser | null>(null);
  const [loading, setLoading] = useState(true);
  const router = useRouter();

  useEffect(() => {
    try {
      const storedUser = localStorage.getItem('appUser');
      if (storedUser) {
        _setUser(JSON.parse(storedUser));
      }
    } catch (error) {
      console.error("Failed to parse user from localStorage", error);
      localStorage.removeItem('appUser');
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
    setUser(null);
    router.push('/quick-login');
  }, [setUser, router]);

  const value = useMemo(() => ({
    user,
    loading,
    setUser,
    logout,
  }), [user, loading, setUser, logout]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export const useAuth = () => {
  return useContext(AuthContext);
};
