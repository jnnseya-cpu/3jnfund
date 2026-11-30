
'use client';

import { useAuth } from '@/lib/auth';
import type { User as AppUser } from '@/lib/types';
import AdminDashboard from '@/components/dashboards/admin-dashboard';
import ProjectOwnerDashboard from '@/components/dashboards/project-owner-dashboard';
import InvestorDashboard from '@/components/dashboards/investor-dashboard';
import DefaultDashboard from '@/components/dashboards/default-dashboard';
import ComplianceOfficerDashboard from '@/components/dashboards/compliance-officer-dashboard';
import SupportDashboard from '@/components/dashboards/support-dashboard';
import AccountingOperatorDashboard from '@/components/dashboards/accounting-operator-dashboard';
import SuperAdminDashboard from '@/components/dashboards/super-admin-dashboard';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { Loader2 } from 'lucide-react';

/**
 * @fileOverview Universal Dashboard Router (V45 Unlock).
 * Renders the most appropriate HUD but allows transit to all nodes.
 */

const dashboardMap: Record<string, React.ComponentType> = {
  SUPER_ADMIN: SuperAdminDashboard,
  ADMIN: AdminDashboard,
  PROJECT_OWNER: ProjectOwnerDashboard,
  INVESTOR: InvestorDashboard,
  COMPLIANCE_OFFICER: ComplianceOfficerDashboard,
  SUPPORT: SupportDashboard,
  ACCOUNTING_OPERATOR: AccountingOperatorDashboard,
};

export default function DashboardPage() {
  const { user, loading } = useAuth();
  
  if (loading) {
      return (
          <div className="flex h-[60vh] w-full items-center justify-center">
              <Loader2 className="h-10 w-10 animate-spin text-primary opacity-20" />
          </div>
      );
  }

  const appUser = user as AppUser | null;
  const rawRole = appUser?.role || 'INVESTOR';
  const role = rawRole.toUpperCase();

  const DashboardComponent = dashboardMap[role] || DefaultDashboard;

  return <DashboardComponent />;
}
