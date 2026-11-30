
'use client';

import InvestorDashboard from '@/components/dashboards/investor-dashboard';
import { AuthWrapper } from '@/lib/auth';

export default function InvestorDashboardPage() {
  return (
    <AuthWrapper>
      <InvestorDashboard />
    </AuthWrapper>
  );
}
