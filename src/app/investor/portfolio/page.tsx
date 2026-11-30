
'use client';

import PortfolioPage from '@/app/dashboard/portfolio/page';
import { AuthWrapper } from '@/firebase/auth-wrapper';

export default function InvestorPortfolioPage() {
  return (
    <AuthWrapper>
      <PortfolioPage />
    </AuthWrapper>
  );
}
