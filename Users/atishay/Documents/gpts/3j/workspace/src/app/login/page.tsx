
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
import type { UserRole } from '@/lib/types';


export default function LoginPage() {
  const [isLoading, setIsLoading] = useState(false);
  const router = useRouter();
  const { signup } = useAuth();

  // Quick login for development
  async function quickLogin(role: UserRole) {
    setIsLoading(true);
    const email = `${role.toLowerCase().replace(/\s/g, '')}-${nanoid(4)}@example.com`;
    try {
      // The signup function is now a mock that just sets the user state
      await signup(email, 'password123', { displayName: `${role} User`, role });
      router.push('/dashboard');
    } catch (err: any) {
       setIsLoading(false);
    }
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
                Enter as Project Owner
            </Button>
            <Button variant="outline" className="w-full" onClick={() => quickLogin('Investor')} disabled={isLoading}>
                {isLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Enter as Investor
            </Button>
            <Button variant="destructive" className="w-full" onClick={() => quickLogin('SuperAdmin')} disabled={isLoading}>
                {isLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Enter as Super Admin
            </Button>
            </div>
        </CardContent>
      </Card>
    </div>
  );
}
