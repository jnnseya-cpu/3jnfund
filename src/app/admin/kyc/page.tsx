
'use client';

import ApprovalsPage from '@/app/dashboard/admin/approvals/page';
import { AuthWrapper } from '@/lib/auth';

export default function AdminKycReviewPage() {
  return (
    <AuthWrapper>
      <ApprovalsPage />
    </AuthWrapper>
  );
}
