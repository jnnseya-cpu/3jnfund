// src/components/stripe-onboard.tsx
'use client';

import React, { useState, useEffect } from 'react';
import type { User, StripeConnectStatus, StripeAccountNode } from '@3jn/shared/types';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Loader2, CheckCircle, AlertTriangle, Zap, Landmark, RefreshCw, Info, Check } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { createStripeConnectAccount, refreshStripeStatus } from '@/lib/api-frontend-services';
import { cn } from '@/lib/utils';
import { useAuth } from '@/lib/auth';
import { useT } from '@/lib/i18n';

/**
 * @fileOverview Institutional Payout Node Onboarding.
 * High-contrast interface for 3JN Fund Project Owners.
 */

export function StripeOnboard({ user }: { user: User }) {
    const t = useT();
    const { toast } = useToast();
    const { refreshUser } = useAuth();
    const [status, setStatus] = useState<StripeConnectStatus>(user.stripeConnectStatus || 'NOT_STARTED');
    const [loading, setLoading] = useState(false);
    const [refreshing, setRefreshing] = useState(false);
    
    useEffect(() => {
        const urlParams = new URLSearchParams(window.location.search);
        // Stripe sends the person back with onboarding=done (older links used success).
        if (['done', 'success'].includes(urlParams.get('onboarding') ?? '')) {
            toast({ title: t('Onboarding Cycle Finalized'), description: t('payout successfully synchronized.') });
            handleRefresh();
        }
    }, []);

    const handleRefresh = async () => {
        setRefreshing(true);
        try {
            const node = await refreshStripeStatus();
            setStatus(node.status as StripeConnectStatus);
            await refreshUser();
            toast({ title: t('Stripe Analytics Synced') });
        } catch (e) {
            console.error("OS_STRIPE_SYNC_FAULT", e);
            toast({ variant: 'destructive', title: t('Sync Error'), description: t('Could not refresh analytics.') });
        } finally {
            setRefreshing(false);
        }
    }

    const createAccountAndRedirect = async () => {
        setLoading(true);
        try {
            // Step 1 & 2: Initialize or Get Link
            const { url } = await createStripeConnectAccount();
            
            // Step 3: Authoritative Transit
            window.location.href = url;
        } catch (error: any) {
            toast({
                variant: 'destructive',
                title: t('Deployment Fault'),
                description: error.message ? t(error.message) : t('Infrastructure latency detected during payout initialization.'),
            });
            setLoading(false);
        }
    };

    return (
        <Card className="border-2 border-primary/10 shadow-2xl bg-card overflow-hidden">
            <CardHeader className="bg-secondary/10 border-b flex flex-row items-center justify-between py-6">
                <div>
                    <CardTitle className="text-xs font-bold flex items-center gap-2">
                        <Landmark className="text-primary" size={16} /> {t('Payout Synchronization')}
                    </CardTitle>
                    <CardDescription className="text-xs font-bold opacity-60">
                        {t('Project owners require a verified capital disbursement to receive cycle yields.')}
                    </CardDescription>
                </div>
                {user.stripeConnectedAccountId && (
                    <Button variant="ghost" size="icon" onClick={handleRefresh} disabled={refreshing}>
                        <RefreshCw className={cn("h-4 w-4 text-primary", refreshing && "animate-spin")} />
                    </Button>
                )}
            </CardHeader>
            <CardContent className="space-y-8 pt-8 p-10">
                 <div className="flex flex-col md:flex-row items-center justify-between p-8 border-2 border-primary/5 bg-secondary gap-8">
                    <div className="flex items-center gap-6">
                        {status === 'COMPLETED' ? (
                            <div className="p-4 bg-green-100 rounded-full shadow-inner"><CheckCircle className="h-8 w-8 text-green-600" /></div>
                        ) : (
                            <div className="p-4 bg-amber-100 rounded-full shadow-inner"><AlertTriangle className="h-8 w-8 text-amber-600" /></div>
                        )}
                        <div className="space-y-1">
                            <p className="text-sm font-bold text-foreground">Stripe Connect Express</p>
                            <div className="flex items-center gap-2">
                                <p className="text-xs font-bold text-muted-foreground">{t('Current Protocol Status:')}</p>
                                <Badge variant={status === 'COMPLETED' ? 'default' : 'secondary'} className="h-6 text-xs font-bold px-3">
                                    {t(status.replace('_', ' '))}
                                </Badge>
                            </div>
                        </div>
                    </div>
                     <Button 
                        onClick={createAccountAndRedirect} 
                        disabled={loading || status === 'COMPLETED'}
                        className="font-bold text-xs px-10 h-14 shadow-xl shadow-primary/20 min-w-[240px]"
                    >
                        {loading ? <Loader2 className="animate-spin h-5 w-5 mr-3" /> : <Zap className="h-5 w-5 mr-3"/>}
                        {status === 'COMPLETED' ? t('NODE AUTHORIZED') :
                         status === 'PENDING' ? t('RESUME ONBOARDING') : t('AUTHORIZE PAYOUT NODE')}
                    </Button>
                </div>
                
                <div className="grid md:grid-cols-2 gap-8 pt-4">
                    <div className="p-6 border-2 border-dashed border-primary/10 space-y-4">
                        <h4 className="text-xs font-bold text-primary flex items-center gap-2"><div className="h-1.5 w-1.5 bg-primary" /> {t('Requirements')}</h4>
                        <ul className="space-y-3">
                            <li className="flex items-center gap-3 text-xs font-bold opacity-60">
                                <div className={cn("h-4 w-4 rounded-full border flex items-center justify-center", status === 'COMPLETED' ? "bg-primary border-primary text-primary-foreground" : "border-primary/20")}>{status === 'COMPLETED' && <Check size={10}/>}</div>
                                {t('Onboarding Protocol Finalized')}
                            </li>
                            <li className="flex items-center gap-3 text-xs font-bold opacity-60">
                                <div className={cn("h-4 w-4 rounded-full border flex items-center justify-center", user.kycStatus === 'APPROVED' ? "bg-primary border-primary text-primary-foreground" : "border-primary/20")}>{user.kycStatus === 'APPROVED' && <Check size={10}/>}</div>
                                {t('Identity Verified (KYC)')}
                            </li>
                            <li className="flex items-center gap-3 text-xs font-bold opacity-60">
                                <div className={cn("h-4 w-4 rounded-full border flex items-center justify-center", status === 'COMPLETED' ? "bg-primary border-primary text-primary-foreground" : "border-primary/20")}>{status === 'COMPLETED' && <Check size={10}/>}</div>
                                {t('Capital Exit Authorization')}
                            </li>
                        </ul>
                    </div>
                    <div className="bg-[#020617] text-white p-8 space-y-4 shadow-xl relative overflow-hidden">
                        <div className="scanning-line absolute inset-0 opacity-10 pointer-events-none"></div>
                        <div className="flex items-center gap-3 text-primary relative z-10">
                            <Info size={18} />
                            <h4 className="text-xs font-bold">{t('Commercial Advisory')}</h4>
                        </div>
                        <p className="text-xs font-medium leading-loose text-white/60 relative z-10">
                            {t('Verification is handled via the Global AI. Ensure your business documentation are synchronized before initializing the disbursement cycle.')}
                        </p>
                    </div>
                </div>
            </CardContent>
        </Card>
    );
}