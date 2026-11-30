'use client';

import { Loader2 } from 'lucide-react';
import { useAuth } from '@/lib/auth';
import { InvestorOverview } from '@/components/dashboards/investor-overview';
import { FounderOverview } from '@/components/dashboards/founder-overview';
import { StaffOverview } from '@/components/dashboards/staff-overview';

/** Each role gets its own overview, all built from live data. */
export default function DashboardPage() {
  const { user, loading } = useAuth();
  if (loading || !user) return <div className="flex h-[50vh] items-center justify-center"><Loader2 className="animate-spin" /></div>;
  if (user.role === 'PROJECT_OWNER') return <FounderOverview />;
  if (user.role === 'INVESTOR') return <InvestorOverview />;
  return <StaffOverview />;
}
