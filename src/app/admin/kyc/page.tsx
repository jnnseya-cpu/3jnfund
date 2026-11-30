
'use client';

import ApprovalsPage from '@/app/dashboard/admin/approvals/page';
import { AuthWrapper } from '@/firebase/auth-wrapper';

export default function AdminKycReviewPage() {
  return (
    <AuthWrapper>
      <ApprovalsPage />
    </AuthWrapper>
  );
}
