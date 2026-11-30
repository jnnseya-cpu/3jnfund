
'use client';

import ProjectOwnerDashboard from '@/components/dashboards/project-owner-dashboard';
import { AuthWrapper } from '@/lib/auth';

export default function ProjectOwnerDashboardPage() {
  return (
    <AuthWrapper>
      <ProjectOwnerDashboard />
    </AuthWrapper>
  );
}
