'use client';

import type { ReactNode } from 'react';
import { AuthProvider } from '@/lib/auth/use-auth';
import { Toaster } from '@/components/ui/toaster';
import { CurrencyProvider } from '@/lib/currency';
import { I18nProvider } from '@/lib/i18n';
import type { Lang } from '@3jn/shared/i18n';

export function Providers({ children, lang = 'en' }: { children: ReactNode; lang?: Lang }) {
  return (
    <I18nProvider lang={lang}>
    <AuthProvider>
      <CurrencyProvider>{children}</CurrencyProvider>
      <Toaster />
    </AuthProvider>
    </I18nProvider>
  );
}
