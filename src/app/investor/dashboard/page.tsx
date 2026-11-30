
'use client';

import InvestorDashboard from '@/components/dashboards/investor-dashboard';
import { AuthWrapper } from '@/firebase/auth-wrapper';

export default function InvestorDashboardPage() {
  return (
    <AuthWrapper>
      <InvestorDashboard />
    </AuthWrapper>
  );
}
