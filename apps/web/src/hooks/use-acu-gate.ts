
'use client';

import { useUser } from '@/lib/auth';
import type { User as AppUser } from '@3jn/shared/types';
import { useToast } from '@/hooks/use-toast';
import { useRouter } from 'next/navigation';

/**
 * @fileOverview Universal ACU Access Gate V2.
 * Enforces strict credit checks and provides transit to top-up nodes.
 */

export function useAcuGate() {
  const user = useUser() as AppUser | null;
  const { toast } = useToast();
  const router = useRouter();

  const balance = user?.wallet?.totalAcuBalance ?? 0;
  const isAdmin = user?.role === 'SUPER_ADMIN' || user?.role === 'ADMIN';

  const checkAccess = (cost: number, actionName: string): boolean => {
    if (!user) return false;
    if (isAdmin) return true;

    if (balance < cost) {
      toast({
        variant: "destructive",
        title: "ACU Node Depleted",
        description: `Deployment of '${actionName}' requires ${cost} ACU. Current node balance: ${balance}. Please re-capitalize.`,
      });
      return false;
    }

    return true;
  };

  const redirectToTopup = () => {
    router.push('/dashboard/wallet');
  };

  return { 
    checkAccess, 
    redirectToTopup,
    balance,
    isAdmin,
    isGated: !isAdmin
  };
}
