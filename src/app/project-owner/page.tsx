'use client';

import { useAuth } from '@/firebase';
import ProjectOwnerDashboard from '@/components/dashboards/project-owner-dashboard';
import Header from '@/components/header';
import Footer from '@/components/footer';
import { AuthWrapper } from '@/firebase/auth-wrapper';

/**
 * @fileOverview Project Owner Infrastructure Root.
 */

export default function ProjectOwnerRootPage() {
  return (
    <AuthWrapper>
      <div className="flex flex-col min-h-screen">
        <Header />
        <main className="flex-grow p-6 lg:p-12 max-w-7xl mx-auto w-full">
            <ProjectOwnerDashboard />
        </main>
        <Footer />
      </div>
    </AuthWrapper>
  );
}
