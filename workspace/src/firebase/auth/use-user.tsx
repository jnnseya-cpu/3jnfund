
'use client';
import { useAuth } from './use-auth';
import type { User as AppUser } from '@/lib/types';

export function useUser(): AppUser | null {
  const auth = useAuth();
  return auth.user;
}
