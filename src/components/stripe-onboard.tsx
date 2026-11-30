// src/components/stripe-onboard.tsx
'use client';

import React, { useState, useEffect } from 'react';
import type { User, StripeConnectStatus, StripeAccountNode } from '@/lib/types';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Loader2, CheckCircle, AlertTriangle, Zap, Landmark, RefreshCw, Info, Check } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { createStripeConnectAccount, refreshStripeStatus } from '@/lib/api-frontend-services';
import { cn } from '@/lib/utils';
import { useAuth } from '@/firebase';

/**
 * @fileOverview Institutional Payout Node Onboarding.
 * High-contrast interface for 3JN Fund Project Owners.
 */

export function StripeOnboard({ user }: { user: User }) {
    const { toast } = useToast();
    const { refreshUser } = useAuth();
    const [status, setStatus] = useState<StripeConnectStatus>(user.stripeConnectStatus || 'NOT_STARTED');
    const [loading, setLoading] = useState(false);
    const [refreshing, setRefreshing] = useState(false);
    
    useEffect(() => {
        const urlParams = new URLSearchParams(window.location.search);
        if (urlParams.get('onboarding') === 'success') {
            toast({ title: 'Onboarding Cycle Node Finalized', description: 'Institutional payout node successfully synchronized.' });
            handleRefresh();
        }
    }, []);

    const handleRefresh = async () => {
        setRefreshing(true);
        try {
            const node = await refreshStripeStatus();
            setStatus(node.status as StripeConnectStatus);
            await refreshUser();
            toast({ title: 'Stripe Telemetry Synced' });
        } catch (e) {
            console.error("OS_STRIPE_SYNC_FAULT", e);
            toast({ variant: 'destructive', title: 'Sync Error', description: 'Could not refresh node telemetry.' });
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
                title: 'Deployment Fault',
                description: error.message || 'Infrastructure latency detected during payout node initialization.',
            });
            setLoading(false);
        }
    };

    return (
        <Card className="rounded-none border-2 border-primary/10 shadow-2xl bg-white overflow-hidden">
            <CardHeader className="bg-secondary/10 border-b flex flex-row items-center justify-between py-6">
                <div>
                    <CardTitle className="text-xs font-black uppercase tracking-[0.2em] flex items-center gap-2">
                        <Landmark className="text-primary" size={16} /> Payout Node Synchronization
                    </CardTitle>
                    <CardDescription className="text-[10px] font-bold uppercase opacity-60">
                        Project owners require a verified capital disbursement node to receive cycle yields.
                    </CardDescription>
                </div>
                {user.stripeConnectedAccountId && (
                    <Button variant="ghost" size="icon" onClick={handleRefresh} disabled={refreshing}>
                        <RefreshCw className={cn("h-4 w-4 text-primary", refreshing && "animate-spin")} />
                    </Button>
                )}
            </CardHeader>
            <CardContent className="space-y-8 pt-8 p-10">
                 <div className="flex flex-col md:flex-row items-center justify-between p-8 border-2 border-primary/5 bg-slate-50 gap-8">
                    <div className="flex items-center gap-6">
                        {status === 'COMPLETED' ? (
                            <div className="p-4 bg-green-100 rounded-full shadow-inner"><CheckCircle className="h-8 w-8 text-green-600" /></div>
                        ) : (
                            <div className="p-4 bg-amber-100 rounded-full shadow-inner"><AlertTriangle className="h-8 w-8 text-amber-600" /></div>
                        )}
                        <div className="space-y-1">
                            <p className="text-sm font-black uppercase tracking-widest text-foreground">Stripe Connect Express</p>
                            <div className="flex items-center gap-2">
                                <p className="text-[10px] font-bold text-muted-foreground uppercase">Current Protocol Status:</p>
                                <Badge variant={status === 'COMPLETED' ? 'default' : 'secondary'} className="rounded-none h-6 text-[10px] font-black uppercase tracking-[0.2em] px-3">
                                    {status.replace('_', ' ')}
                                </Badge>
                            </div>
                        </div>
                    </div>
                     <Button 
                        onClick={createAccountAndRedirect} 
                        disabled={loading || status === 'COMPLETED'}
                        className="rounded-none font-black text-xs uppercase tracking-widest px-10 h-14 shadow-xl shadow-primary/20 min-w-[240px]"
                    >
                        {loading ? <Loader2 className="animate-spin h-5 w-5 mr-3" /> : <Zap className="h-5 w-5 mr-3"/>}
                        {status === 'COMPLETED' ? 'NODE AUTHORIZED' :
                         status === 'PENDING' ? 'RESUME ONBOARDING' : 'AUTHORIZE PAYOUT NODE'}
                    </Button>
                </div>
                
                <div className="grid md:grid-cols-2 gap-8 pt-4">
                    <div className="p-6 border-2 border-dashed border-primary/10 rounded-none space-y-4">
                        <h4 className="text-[11px] font-black uppercase tracking-widest text-primary flex items-center gap-2"><div className="h-1.5 w-1.5 bg-primary" /> Institutional Requirements</h4>
                        <ul className="space-y-3">
                            <li className="flex items-center gap-3 text-[10px] font-bold uppercase opacity-60">
                                <div className={cn("h-4 w-4 rounded-full border flex items-center justify-center", status === 'COMPLETED' ? "bg-primary border-primary text-white" : "border-primary/20")}>{status === 'COMPLETED' && <Check size={10}/>}</div>
                                Onboarding Protocol Finalized
                            </li>
                            <li className="flex items-center gap-3 text-[10px] font-bold uppercase opacity-60">
                                <div className={cn("h-4 w-4 rounded-full border flex items-center justify-center", user.kycStatus === 'APPROVED' ? "bg-primary border-primary text-white" : "border-primary/20")}>{user.kycStatus === 'APPROVED' && <Check size={10}/>}</div>
                                Identity Node Verified (KYC)
                            </li>
                            <li className="flex items-center gap-3 text-[10px] font-bold uppercase opacity-60">
                                <div className={cn("h-4 w-4 rounded-full border flex items-center justify-center", status === 'COMPLETED' ? "bg-primary border-primary text-white" : "border-primary/20")}>{status === 'COMPLETED' && <Check size={10}/>}</div>
                                Capital Exit Authorization
                            </li>
                        </ul>
                    </div>
                    <div className="bg-[#020617] text-white p-8 space-y-4 shadow-xl relative overflow-hidden">
                        <div className="scanning-line absolute inset-0 opacity-10 pointer-events-none"></div>
                        <div className="flex items-center gap-3 text-primary relative z-10">
                            <Info size={18} />
                            <h4 className="text-[10px] font-black uppercase tracking-[0.3em]">Commercial Advisory</h4>
                        </div>
                        <p className="text-[11px] font-medium leading-loose text-white/60 uppercase relative z-10">
                            Verification is handled via the Global Intelligence Layer. Ensure your business documentation nodes are synchronized before initializing the disbursement cycle.
                        </p>
                    </div>
                </div>
            </CardContent>
        </Card>
    );
}