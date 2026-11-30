
'use client';

import Link from 'next/link';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { Logo } from '@/components/logo';
import { useState } from 'react';
import { Loader2 } from 'lucide-react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAuth } from '@/firebase';
import { nanoid } from 'nanoid';
import type { UserRole } from '@/lib/types';

const formSchema = z.object({
  email: z.string().email({ message: 'Please enter a valid email.' }),
  password: z.string().min(1, { message: 'Password is required.' }),
});

export default function LoginPage() {
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();
  const searchParams = useSearchParams();
  const { login, signup } = useAuth();

  const form = useForm<z.infer<typeof formSchema>>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      email: '',
      password: '',
    },
  });

  async function onSubmit(values: z.infer<typeof formSchema>) {
    setIsLoading(true);
    setError(null);
    try {
      await login(values.email, values.password);
      const redirectUrl = searchParams.get('redirectUrl') || '/dashboard';
      window.location.href = redirectUrl; // Use window location to force a full page reload and cookie reading
    } catch (err: any) {
      if (err.code === 'auth/invalid-credential') {
        setError("Invalid email or password. Please try again.");
      } else {
        setError(err.message || "An unknown error occurred.");
      }
      setIsLoading(false);
    }
  }

  // Quick login for development
  async function quickLogin(role: UserRole) {
    setIsLoading(true);
    setError(null);
    const email = `${role.toLowerCase().replace(/\s/g, '')}-${nanoid(4)}@example.com`;
    const password = 'password123';
    try {
      await signup(email, password, { displayName: `${role} User`, role });
      const redirectUrl = searchParams.get('redirectUrl') || '/dashboard';
      window.location.href = redirectUrl;
    } catch (err: any) {
       setError(err.message || "An unknown error occurred.");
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
          <CardDescription>Select a role to bypass authentication.</CardDescription>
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
               Quick Login: ADMIN
            </Button>
          </div>
        </CardContent>
         <CardFooter className="flex-col">
          <p className="mt-4 text-center text-sm text-muted-foreground">
            Don&apos;t have an account?{' '}
            <Link href="/signup" className="underline font-semibold hover:text-primary">
              Sign up
            </Link>
          </p>
        </CardFooter>
      </Card>
    </div>
  );
}
