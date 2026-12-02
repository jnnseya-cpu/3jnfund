import Link from 'next/link';
import { cn } from '@/lib/utils';

/**
 * The 3JN Fund ring (brushed champagne metal and emerald), cut from the brand
 * logo file: public/brand/3jn-mark.png. The full logo for light backgrounds
 * is public/brand/3jn-fund-logo.png.
 */
export function LogoMark({ size = 36, className, title = '3JN Fund' }: { size?: number; className?: string; title?: string }) {
  // eslint-disable-next-line @next/next/no-img-element -- small static brand asset
  return <img src="/brand/3jn-mark.png" width={size} height={size} alt={title} className={cn('shrink-0 select-none', className)} draggable={false} />;
}

/** Ring + "3JN Fund" wordmark (light, for the dark site), linking home. */
export function Logo({ className, size = 36, href = '/' }: { className?: string; size?: number; href?: string }) {
  return (
    <Link href={href} className={cn('flex items-center gap-2.5', className)} aria-label="3JN Fund home">
      <LogoMark size={size} title="" />
      <span className="font-display text-[1.45rem] font-extrabold leading-none tracking-tight text-[hsl(var(--lux-text))]">3JN Fund</span>
    </Link>
  );
}
