'use client';

import { useAuth } from '@/firebase';
import InvestorDashboard from '@/components/dashboards/investor-dashboard';
import Header from '@/components/header';
import Footer from '@/components/footer';
import { AuthWrapper } from '@/firebase/auth-wrapper';

/**
 * @fileOverview Investor Intelligence Root.
 */

export default function InvestorRootPage() {
  return (
    <AuthWrapper>
      <div className="flex flex-col min-h-screen">
        <Header />
        <main className="flex-grow p-6 lg:p-12 max-w-7xl mx-auto w-full">
            <InvestorDashboard />
        </main>
        <Footer />
      </div>
    </AuthWrapper>
  );
}
