
'use client';

import PortfolioPage from '@/app/dashboard/portfolio/page';
import { AuthWrapper } from '@/lib/auth';

export default function InvestorPortfolioPage() {
  return (
    <AuthWrapper>
      <PortfolioPage />
    </AuthWrapper>
  );
}
