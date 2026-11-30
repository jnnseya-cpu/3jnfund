
'use client';

import React, { useEffect } from 'react';
import { useRouter, usePathname } from "next/navigation";
import { useAuth } from '@/firebase/auth/use-auth';
import { Loader2 } from 'lucide-react';

export function AuthWrapper({ children }: { children: React.ReactNode }) {
    const { user, loading } = useAuth();
    const router = useRouter();
    const pathname = usePathname();

    useEffect(() => {
        if (!loading && !user && !pathname.startsWith('/quick-login')) {
            router.push('/quick-login');
        }
    }, [user, loading, router, pathname]);

    if (loading) {
        return (
            <div className="flex h-screen w-full items-center justify-center">
                <Loader2 className="h-8 w-8 animate-spin" />
            </div>
        );
    }
    
    // If there's no user, and we're not on the login page, don't render children to prevent flashes of content
    if (!user && !pathname.startsWith('/quick-login')) {
        return null;
    }

    return <>{children}</>;
}
