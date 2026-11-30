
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
import { Loader2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/firebase';
import { nanoid } from 'nanoid';
import type { UserRole, User } from '@/lib/types';


export default function QuickLoginPage() {
  const [isLoading, setIsLoading] = useState(false);
  const router = useRouter();
  const { setUser } = useAuth();

  // Quick login for development
  function quickLogin(role: UserRole) {
    setIsLoading(true);
    
    let mockUser: Partial<User> = {};

    if (role === 'ProjectOwner') {
        mockUser = {
            id: "owner-test-001",
            role: "ProjectOwner",
            name: "Test Owner",
            email: "owner@test.com"
        };
    } else if (role === 'Investor') {
        mockUser = {
            id: "investor-test-001",
            role: "Investor",
            name: "Test Investor",
            email: "investor@test.com"
        };
    } else if (role === 'SuperAdmin') {
         mockUser = {
            id: "superadmin-test-001",
            role: "SuperAdmin",
            name: "Root Admin",
            email: "admin@test.com"
        };
    }
    
    setUser(mockUser as User);

    // Redirect based on role
    let redirectPath = '/dashboard';
    if (role === 'ProjectOwner') {
        redirectPath = '/dashboard'; // All roles go to dashboard
    } else if (role === 'Investor') {
        redirectPath = '/dashboard';
    } else if (role === 'SuperAdmin') {
        redirectPath = '/dashboard';
    }
    
    router.push(redirectPath);
  }

  return (
    <div className="flex items-center justify-center min-h-screen bg-secondary">
      <Card className="w-full max-w-sm">
        <CardHeader className="text-center">
          <Link href="/" className="flex items-center justify-center space-x-2 mb-4">
            <Logo />
            <span className="font-bold text-lg">3JN CrowdFunding</span>
          </Link>
          <CardTitle className="text-2xl font-headline">Testing Dashboard</CardTitle>
          <CardDescription>Select a role to access the platform.</CardDescription>
        </CardHeader>
        <CardContent>
            <div className="mt-4 space-y-2">
             <Button variant="outline" className="w-full" onClick={() => quickLogin('ProjectOwner')} disabled={isLoading}>
                {isLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Quick Login: OWNER
            </Button>
            <Button variant="outline" className="w-full" onClick={() => quickLogin('Investor')} disabled={isLoading}>
                {isLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Quick Login: INVESTOR
            </Button>
            <Button variant="destructive" className="w-full" onClick={() => quickLogin('SuperAdmin')} disabled={isLoading}>
                {isLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Quick Login: SUPERADMIN
            </Button>
            </div>
        </CardContent>
      </Card>
    </div>
  );
}
