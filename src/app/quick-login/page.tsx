
'use client';

import Link from 'next/link';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Logo } from '@/components/logo';
import { useState } from 'react';
import { Loader2, Zap } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/firebase';
import type { UserRole, User } from '@/lib/types';

/**
 * @fileOverview Institutional Testing Dashboard.
 * Authorizes role-specific namespaces: /project-owner, /investor, /admin, /super-admin.
 */

export default function QuickLoginPage() {
  const [isLoading, setIsLoading] = useState(false);
  const router = useRouter();
  const { setUser } = useAuth();

  // Quick login for development
  function quickLogin(role: UserRole) {
    setIsLoading(true);
    
    const mockUser: Partial<User> & { createdAt?: string; updatedAt?: string; lastLoginAt?: string } = {
        uid: `node_${role.toLowerCase()}_001`,
        id: `node_${role.toLowerCase()}_001`,
        email: `${role.toLowerCase()}@intelligence.os`,
        displayName: `${role.replace('_', ' ')} NODE`,
        role: role,
        accountStatus: 'ACTIVE',
        profileStatus: 'COMPLETE',
        kycStatus: 'APPROVED',
        stripeConnectStatus: role === 'PROJECT_OWNER' ? 'COMPLETED' : 'NOT_STARTED',
        stripeConnectedAccountId: role === 'PROJECT_OWNER' ? 'acct_mock' : null,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        lastLoginAt: new Date().toISOString(),
        name: `${role.replace('_', ' ')} NODE`,
        wallet: {
            totalAcuBalance: 5000,
            paidAcuBalance: 4000,
            promoAcuBalance: 1000
        }
    };
    
    setUser(mockUser as User);

    // Redirect to role-specific dashboard namespace
    const prefix = role.toLowerCase().replace('_', '-');
    router.push(`/${prefix}/dashboard`);
  }

  return (
    <div className="flex items-center justify-center min-h-screen bg-[#020617]">
      <Card className="w-full max-w-sm rounded-none border-2 border-primary/20 shadow-2xl bg-white">
        <CardHeader className="text-center border-b bg-secondary/10">
          <Link href="/" className="flex items-center justify-center space-x-2 mb-4">
            <Logo />
          </Link>
          <CardTitle className="text-sm font-black uppercase tracking-[0.3em] text-primary">Intelligence Command</CardTitle>
          <CardDescription className="text-[10px] font-bold uppercase opacity-60">Authorize Role-Based Path Transit.</CardDescription>
        </CardHeader>
        <CardContent className="p-8">
            <div className="space-y-3">
             <Button variant="destructive" className="w-full h-12 rounded-none font-black uppercase text-[10px] tracking-widest shadow-xl shadow-red-500/10" onClick={() => quickLogin('SUPER_ADMIN')} disabled={isLoading}>
                {isLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Authorize: SUPER_ADMIN
            </Button>
            <Button variant="outline" className="w-full h-12 rounded-none font-black uppercase text-[10px] tracking-widest border-2 border-primary/20" onClick={() => quickLogin('ADMIN')} disabled={isLoading}>
                {isLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Authorize: ADMIN
            </Button>
             <Button variant="outline" className="w-full h-12 rounded-none font-black uppercase text-[10px] tracking-widest border-2 border-primary/20" onClick={() => quickLogin('PROJECT_OWNER')} disabled={isLoading}>
                {isLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Authorize: PROJECT_OWNER
            </Button>
            <Button variant="outline" className="w-full h-12 rounded-none font-black uppercase text-[10px] tracking-widest border-2 border-primary/20" onClick={() => quickLogin('INVESTOR')} disabled={isLoading}>
                {isLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Authorize: INVESTOR
            </Button>
            </div>
        </CardContent>
      </Card>
    </div>
  );
}
