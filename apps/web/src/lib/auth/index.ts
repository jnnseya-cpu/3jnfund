export { AuthProvider, useAuth } from './use-auth';
export type { SignupInfo } from './use-auth';
export { AuthWrapper } from './auth-wrapper';

import { useAuth } from './use-auth';
import type { User } from '@3jn/shared/types';

/** Convenience hook: the signed-in user or null. */
export function useUser(): User | null {
  return useAuth().user;
}
