
'use client';

import ProjectOwnerDashboard from '@/components/dashboards/project-owner-dashboard';
import { AuthWrapper } from '@/firebase/auth-wrapper';

export default function ProjectOwnerDashboardPage() {
  return (
    <AuthWrapper>
      <ProjectOwnerDashboard />
    </AuthWrapper>
  );
}
