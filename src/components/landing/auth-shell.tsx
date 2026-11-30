import Image from 'next/image';
import type { ReactNode } from 'react';
import { Wordmark } from './nav';

/** Split-screen frame for sign-in / sign-up: photography left, form right. */
export function AuthShell({
  title,
  subtitle,
  image,
  quote,
  children,
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  image: string;
  quote: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="lux grid min-h-screen lg:grid-cols-2">
      <aside className="relative hidden overflow-hidden lg:block grain">
        <Image src={image} alt="" fill priority sizes="50vw" className="object-cover" />
        <div className="absolute inset-0 bg-gradient-to-t from-[hsl(var(--lux-ink))] via-[hsl(var(--lux-ink)/0.45)] to-[hsl(var(--lux-ink)/0.25)]" />
        <div className="absolute left-12 top-10">
          <Wordmark />
        </div>
        <p className="font-display absolute bottom-14 left-12 right-12 text-4xl leading-tight">{quote}</p>
      </aside>

      <main className="flex flex-col justify-center px-6 py-16 sm:px-12 lg:px-20">
        <div className="mb-12 lg:hidden">
          <Wordmark />
        </div>
        <div className="mx-auto w-full max-w-md">
          <h1 className="font-display text-4xl sm:text-5xl">{title}</h1>
          {subtitle && <p className="mt-3 text-[hsl(var(--lux-muted))]">{subtitle}</p>}
          <div className="mt-10">{children}</div>
        </div>
      </main>
    </div>
  );
}

export const luxInput =
  'mt-2 block w-full border-0 border-b border-[hsl(var(--lux-text)/0.2)] bg-transparent px-0 py-3 text-base text-[hsl(var(--lux-text))] placeholder:text-[hsl(var(--lux-faint))] focus:border-[hsl(var(--lux-gold))] focus:outline-none focus:ring-0 transition-colors';

export const luxLabel = 'block text-[0.7rem] uppercase tracking-[0.2em] text-[hsl(var(--lux-muted))]';
