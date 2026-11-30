
'use client';
import {
  createContext,
  useContext,
  useEffect,
  useState,
  useMemo,
} from 'react';

import {
  onAuthStateChanged,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  sendPasswordResetEmail,
  signOut,
  updateProfile,
} from 'firebase/auth';

import { useFirebase } from '../client-provider';
import type { UserCredential, UserInfo } from 'firebase/auth';
import type { User as AppUser, UserRole } from '@/lib/types';
import { apiRequest } from '@/lib/api-client';

interface AuthContextValue {
  user: AppUser | null;
  loading: boolean;
  error: Error | null;
  login: (email: string, pass: string) => Promise<UserCredential>;
  signup: (email: string, pass: string, userInfo: Partial<UserInfo> & { role: UserRole }) => Promise<UserCredential>;
  logout: () => Promise<void>;
  resetPassword: (email: string) => Promise<void>;
  refreshUser: () => Promise<void>;
  /** Dev-only: set a mock user client-side (used by /quick-login). */
  setUser: (user: AppUser | null) => void;
}

const AuthContext = createContext<AuthContextValue>({
  user: null,
  loading: true,
  error: null,
  login: () => { throw new Error('Not implemented') },
  signup: () => { throw new Error('Not implemented') },
  logout: () => { throw new Error('Not implemented') },
  resetPassword: () => { throw new Error('Not implemented') },
  refreshUser: () => { throw new Error('Not implemented') },
  setUser: () => { throw new Error('Not implemented') },
});

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const { auth } = useFirebase();
  const [user, setUser] = useState<AppUser | null>(null);
  const [error, setError] = useState<Error | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchUser = async (firebaseUser: any) => {
    try {
      const { user: dbUser } = await apiRequest<{user: AppUser}>('/user/profile');
      setUser({ ...(firebaseUser as any), ...dbUser });
    } catch (e) {
      console.warn("Could not fetch user profile, using auth data as fallback.", e);
      // This is a fallback for the brief period between Firebase auth creation and the backend creating the user doc
      setUser({
        id: firebaseUser.uid,
        email: firebaseUser.email,
        name: firebaseUser.displayName,
        role: 'Investor', // default
        ...firebaseUser,
      });
    }
  };

  const refreshUser = async () => {
    if (!auth?.currentUser) return;
    await auth.currentUser.reload();
    await fetchUser(auth.currentUser);
  }

  useEffect(() => {
    if (!auth) {
        setLoading(true);
        return;
    };

    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      setLoading(true);
      if (firebaseUser) {
        await fetchUser(firebaseUser);
      } else {
        setUser(null);
      }
      setLoading(false);
    });

    return () => unsubscribe();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auth]);

  const value = useMemo(() => {
    const login = async (email: string, pass: string) => {
      if (!auth) throw new Error('Auth is not initialized');
      const cred = await signInWithEmailAndPassword(auth, email, pass);
      const idToken = await cred.user.getIdToken();
      await apiRequest('/auth/login', { method: "POST", body: { idToken }, auth: false });
      await refreshUser();
      return cred;
    };

    const signup = async (email: string, pass: string, userInfo: Partial<UserInfo> & { role: UserRole }) => {
      if (!auth) throw new Error('Auth is not initialized');
      const userCredential = await createUserWithEmailAndPassword(auth, email, pass);
      const { user: firebaseUser } = userCredential;

      await updateProfile(firebaseUser, {
        displayName: userInfo.displayName,
        photoURL: userInfo.photoURL || `https://avatar.vercel.sh/${userInfo.displayName || firebaseUser.email}.png`
      });

      const idToken = await firebaseUser.getIdToken();
      await apiRequest('/auth/signup', {
          method: "POST",
          body: { idToken, name: userInfo.displayName, email: firebaseUser.email, role: userInfo.role },
          auth: false,
      });

      await refreshUser();

      return userCredential;
    };
    
    const resetPassword = async (email: string) => {
        if (!auth) {
            throw new Error('Auth is not initialized');
        }
        await sendPasswordResetEmail(auth, email);
    }

    const logout = async () => {
      if (!auth) {
        throw new Error('Auth is not initialized');
      }
      await signOut(auth);
      await apiRequest('/auth/logout', { method: 'POST', auth: false });
      setUser(null);
    };

    return { user, loading, error, login, signup, logout, resetPassword, refreshUser, setUser };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, loading, error, auth]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
