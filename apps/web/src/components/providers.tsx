'use client';

import type { ReactNode } from 'react';
import { AuthProvider } from '@/lib/auth/use-auth';
import { Toaster } from '@/components/ui/toaster';
import { CurrencyProvider } from '@/lib/currency';

export function Providers({ children }: { children: ReactNode }) {
  return (
    <AuthProvider>
      <CurrencyProvider>{children}</CurrencyProvider>
      <Toaster />
    </AuthProvider>
  );
}
