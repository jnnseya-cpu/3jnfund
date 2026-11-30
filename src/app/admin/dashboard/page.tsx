
'use client';

import AdminDashboard from '@/components/dashboards/admin-dashboard';
import { AuthWrapper } from '@/firebase/auth-wrapper';

export default function AdminDashboardPage() {
  return (
    <AuthWrapper>
      <AdminDashboard />
    </AuthWrapper>
  );
}
