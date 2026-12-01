'use client';

import { useEffect, type ReactNode } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { Loader2 } from 'lucide-react';
import { useAuth } from './use-auth';
import type { UserRole } from '@3jn/shared/types';

/**
 * Renders children only for a signed-in user (optionally with one of `roles`).
 * Signed-out visitors are sent to /login and brought back afterwards.
 * The API enforces the same rules server-side; this only controls the UI.
 */
export function AuthWrapper({ children, roles }: { children: ReactNode; roles?: UserRole[] }) {
  const { user, loading } = useAuth();
  const router = useRouter();
  const pathname = usePathname();

  const allowed =
    !!user && (!roles || roles.includes(user.role) || (user.role === 'SUPER_ADMIN' && roles.includes('ADMIN')));

  useEffect(() => {
    if (loading) return;
    if (!user) router.replace(`/login?next=${encodeURIComponent(pathname || '/dashboard')}`);
    else if (!allowed) router.replace('/dashboard');
  }, [loading, user, allowed, router, pathname]);

  if (loading || !allowed) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center" role="status" aria-label="Loading">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }
  return <>{children}</>;
}
