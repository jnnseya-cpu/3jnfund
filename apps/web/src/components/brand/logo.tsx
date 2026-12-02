import Link from 'next/link';
import { cn } from '@/lib/utils';

/**
 * The 3JN Fund mark: a ring of brushed champagne metal and deep emerald,
 * the two halves sweeping into each other (from the brand logo).
 */
export function LogoMark({ size = 36, className, title = '3JN Fund' }: { size?: number; className?: string; title?: string }) {
  // Angles on a circle of radius 36 around (50, 50); SVG angles run clockwise.
  const pt = (deg: number, r = 36) => {
    const a = (deg * Math.PI) / 180;
    return `${(50 + r * Math.cos(a)).toFixed(2)} ${(50 + r * Math.sin(a)).toFixed(2)}`;
  };
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" role="img" aria-label={title} className={className}>
      <defs>
        <linearGradient id="lm-metal" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#f6f1e4" />
          <stop offset="0.35" stopColor="#d8ccad" />
          <stop offset="0.7" stopColor="#a99d80" />
          <stop offset="1" stopColor="#ece3cc" />
        </linearGradient>
        <linearGradient id="lm-green" x1="1" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#2f8f55" />
          <stop offset="0.55" stopColor="#14603a" />
          <stop offset="1" stopColor="#0b3f25" />
        </linearGradient>
      </defs>
      {/* Champagne half: left and top, slightly thinner, tucked under the green at both ends. */}
      <path d={`M ${pt(112)} A 36 36 0 1 1 ${pt(334)}`} fill="none" stroke="url(#lm-metal)" strokeWidth="13" strokeLinecap="round" />
      {/* Emerald half: right and bottom, wider, sweeping over the metal. */}
      <path d={`M ${pt(322)} A 36 36 0 0 1 ${pt(122)}`} fill="none" stroke="url(#lm-green)" strokeWidth="16" strokeLinecap="round" />
      {/* Soft highlight along the green for depth. */}
      <path d={`M ${pt(338, 41)} A 41 41 0 0 1 ${pt(40, 41)}`} fill="none" stroke="#ffffff" strokeOpacity="0.18" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

/** Mark + "3JN Fund" wordmark, linking home. */
export function Logo({ className, size = 34, href = '/' }: { className?: string; size?: number; href?: string }) {
  return (
    <Link href={href} className={cn('flex items-center gap-2.5', className)} aria-label="3JN Fund home">
      <LogoMark size={size} title="" />
      <span className="leading-none">
        <span className="font-display block text-[1.35rem] font-extrabold tracking-tight text-[hsl(var(--lux-text))]">3JN <span className="text-brand-green">Fund</span></span>
        <span className="mt-0.5 block text-[0.6rem] font-bold uppercase tracking-[0.32em] text-brand-metal">Opportunities</span>
      </span>
    </Link>
  );
}
