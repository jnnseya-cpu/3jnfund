
'use client';

import SuperAdminDashboard from '@/components/dashboards/super-admin-dashboard';
import { AuthWrapper } from '@/firebase/auth-wrapper';

/**
 * @fileOverview Super Admin Root Node Entry.
 * Absolute sovereignty command interface.
 */

export default function SuperAdminDashboardPage() {
  return (
    <AuthWrapper>
      <div className="space-y-10">
        <SuperAdminDashboard />
      </div>
    </AuthWrapper>
  );
}
