
'use client';

import CreateProjectPage from '@/app/dashboard/create-project/page';
import { AuthWrapper } from '@/firebase/auth-wrapper';

export default function ProjectOwnerCreateProjectPage() {
  return (
    <AuthWrapper>
      <CreateProjectPage />
    </AuthWrapper>
  );
}
