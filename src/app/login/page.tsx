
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
import { 
    Loader2, 
    Zap, 
    ShieldCheck, 
    User, 
    Briefcase, 
    ShieldAlert, 
    FileSearch, 
    Headset, 
    Calculator,
    Lock
} from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/firebase';
import type { UserRole, User as AppUser } from '@/lib/types';

/**
 * @fileOverview Institutional Development Access HUD V63.
 * Absolute sovereignty command interface for role-based path transit.
 */

export default function LoginPage() {
  const [isLoading, setIsLoading] = useState(false);
  const router = useRouter();
  const { setUser } = useAuth();

  function quickLogin(role: UserRole) {
    setIsLoading(true);
    
    // Authorization Node Simulation
    const mockUser: AppUser = {
        uid: `node_${role.toLowerCase()}_001`,
        id: `node_${role.toLowerCase()}_001`,
        email: `${role.toLowerCase()}@intelligence.os`,
        displayName: `${role.replace('_', ' ')} NODE`,
        name: `${role.replace('_', ' ')} NODE`,
        role: role,
        accountStatus: 'ACTIVE',
        profileStatus: 'COMPLETE',
        kycStatus: 'APPROVED',
        stripeConnectStatus: role === 'PROJECT_OWNER' ? 'COMPLETED' : 'NOT_STARTED',
        stripeConnectedAccountId: role === 'PROJECT_OWNER' ? 'acct_mock' : null,
        wallet: {
            totalAcuBalance: 5000,
            paidAcuBalance: 4000,
            promoAcuBalance: 1000
        }
    };
    
    // Ingest Identity Node into strategic memory
    setUser(mockUser);

    // Transmit to Dashboard Hub
    router.push('/dashboard');
  }

  const roleNodes = [
    { role: 'SUPER_ADMIN' as UserRole, icon: ShieldAlert, variant: 'destructive' as const, label: 'ROOT_ADMIN' },
    { role: 'ADMIN' as UserRole, icon: Zap, variant: 'outline' as const, label: 'ADMIN_NODE' },
    { role: 'COMPLIANCE_OFFICER' as UserRole, icon: FileSearch, variant: 'outline' as const, label: 'COMPLIANCE' },
    { role: 'PROJECT_OWNER' as UserRole, icon: Briefcase, variant: 'outline' as const, label: 'FOUNDER_NODE' },
    { role: 'INVESTOR' as UserRole, icon: User, variant: 'outline' as const, label: 'CAPITAL_NODE' },
    { role: 'SUPPORT' as UserRole, icon: Headset, variant: 'outline' as const, label: 'SUPPORT_NODE' },
    { role: 'ACCOUNTING_OPERATOR' as UserRole, icon: Calculator, variant: 'outline' as const, label: 'FISCAL_NODE' },
  ];

  return (
    <div className="flex items-center justify-center min-h-screen bg-[#020617] px-4 py-20">
      <div className="scanning-line absolute inset-0 opacity-10 pointer-events-none"></div>
      <Card className="w-full max-w-lg rounded-none border-2 border-primary/20 shadow-2xl bg-white overflow-hidden relative z-10">
        <CardHeader className="text-center border-b bg-secondary/5 py-10 px-8">
          <Link href="/" className="flex items-center justify-center mb-8">
            <Logo />
          </Link>
          <div className="space-y-2">
            <CardTitle className="text-xs font-black uppercase tracking-[0.4em] text-primary">Sovereign Identity Gateway</CardTitle>
            <CardDescription className="text-[10px] font-bold uppercase opacity-60">Authorize Jurisdictional Node Access.</CardDescription>
          </div>
        </CardHeader>
        <CardContent className="p-10 space-y-4">
            <div className="grid gap-3">
                {roleNodes.map((node) => (
                    <Button 
                        key={node.role}
                        variant={node.variant} 
                        className="w-full h-14 rounded-none font-black uppercase text-[11px] tracking-[0.2em] shadow-xl border-2 border-primary/5 hover:border-primary/40 transition-all flex items-center justify-between px-6"
                        onClick={() => quickLogin(node.role)} 
                        disabled={isLoading}
                    >
                        <div className="flex items-center gap-4">
                            <node.icon className="h-5 w-5" />
                            <span>AUTHORIZE: {node.label}</span>
                        </div>
                        {isLoading ? <Loader2 className="animate-spin h-4 w-4" /> : <ShieldCheck size={16} className="opacity-20" />}
                    </Button>
                ))}
            </div>
            
            <div className="mt-8 pt-8 border-t border-primary/5 flex items-start gap-4 opacity-40">
                <Lock className="text-primary shrink-0" size={16} />
                <p className="text-[9px] font-bold uppercase leading-relaxed tracking-tight">
                    Governance protocol active. All sandbox sessions are strictly isolated within the browser memory node. Production transit requires institutional key clearance.
                </p>
            </div>
        </CardContent>
      </Card>
    </div>
  );
}
