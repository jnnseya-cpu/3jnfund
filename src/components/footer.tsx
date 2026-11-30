import { LuxFooter } from '@/components/landing/sections';
import { Concierge } from '@/components/concierge';

/** Site footer for content pages, plus the AI concierge. */
export default function Footer() {
  return (
    <div className="lux">
      <LuxFooter />
      <Concierge />
    </div>
  );
}
