'use client';

import { LuxNav } from '@/components/landing/nav';

/** Site header for content pages: the same navigation as the landing page. */
export default function Header() {
  return (
    <div className="lux">
      <LuxNav />
      {/* Spacer for the fixed navigation bar. */}
      <div className="h-20" aria-hidden />
    </div>
  );
}
