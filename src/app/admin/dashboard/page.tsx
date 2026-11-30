
'use client';

import AdminDashboard from '@/components/dashboards/admin-dashboard';
import { AuthWrapper } from '@/lib/auth';

export default function AdminDashboardPage() {
  return (
    <AuthWrapper>
      <AdminDashboard />
    </AuthWrapper>
  );
}
