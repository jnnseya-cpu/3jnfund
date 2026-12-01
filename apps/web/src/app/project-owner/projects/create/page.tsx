
'use client';

import CreateProjectPage from '@/app/dashboard/create-project/page';
import { AuthWrapper } from '@/lib/auth';

export default function ProjectOwnerCreateProjectPage() {
  return (
    <AuthWrapper>
      <CreateProjectPage />
    </AuthWrapper>
  );
}
