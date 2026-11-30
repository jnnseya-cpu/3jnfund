import { LuxNav } from '@/components/landing/nav';
import { LuxHero } from '@/components/landing/hero';
import {
  LuxStatement,
  LuxOpportunities,
  LuxSectors,
  LuxHowItWorks,
  LuxAudiences,
  LuxProtection,
  LuxRiskNotice,
  LuxClosing,
  LuxFooter,
} from '@/components/landing/sections';

export default function LandingPage() {
  return (
    <div className="lux min-h-screen">
      <LuxNav />
      <main>
        <LuxHero />
        <LuxStatement />
        <LuxOpportunities />
        <LuxSectors />
        <LuxHowItWorks />
        <LuxAudiences />
        <LuxProtection />
        <LuxRiskNotice />
        <LuxClosing />
      </main>
      <LuxFooter />
    </div>
  );
}
