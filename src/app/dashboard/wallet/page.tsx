'use client';

import { useEffect, useState } from 'react';
import { useAuth } from '@/firebase';
import type { User as AppUser, WalletLedgerEntry } from '@/lib/types';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { format } from 'date-fns';
import { getFunctions, httpsCallable } from 'firebase/functions';
import { Loader2, ArrowUpRight, ArrowDownLeft, Gift, PlusCircle, Zap, ShieldCheck } from 'lucide-react';
import { collection, query, where, orderBy, limit, onSnapshot } from 'firebase/firestore';
import { useFirestore } from '@/firebase/client-provider';
import { motion } from "framer-motion";
import { formatCurrency } from '@/lib/utils';

/**
 * @fileOverview Premium ACU Monetization Centre (Integer Core).
 * Standardised node packages: £10, £20, £30.
 */

const transactionTypes: Record<string, { icon: React.ElementType, style: string }> = {
  WELCOME_BONUS: { icon: Gift, style: 'text-green-600' },
  PROMO_GRANT: { icon: Gift, style: 'text-green-600' },
  PAYMENT_CREDIT: { icon: PlusCircle, style: 'text-green-600' },
  ADMIN_CREDIT: { icon: PlusCircle, style: 'text-green-600' },
  AI_DEBIT: { icon: ArrowUpRight, style: 'text-red-600' },
  REVERSAL: { icon: ArrowDownLeft, style: 'text-blue-600' },
};

const PACKAGES = [
  { gbp: 10, acu: 1000, label: "STANDARD NODE" },
  { gbp: 20, acu: 2200, label: "GROWTH NODE (10% Bonus)" },
  { gbp: 30, acu: 3520, label: "INSTITUTIONAL NODE (17% Bonus)" }
];

export default function WalletPage() {
  const { user, loading: authLoading } = useAuth();
  const firestore = useFirestore();
  const [ledger, setLedger] = useState<WalletLedgerEntry[]>([]);
  const [loadingLedger, setLoadingLedger] = useState(true);
  const [loadingTopup, setLoadingTopup] = useState<number | null>(null);
  const functions = getFunctions();
  const createTopupSession = httpsCallable(functions, 'createTopupSession');

  useEffect(() => {
    if (!user || !firestore) return;

    setLoadingLedger(true);
    const ledgerRef = collection(firestore, 'wallet_ledger');
    const q = query(
      ledgerRef,
      where('uid', '==', user.id),
      orderBy('createdAt', 'desc'),
      limit(50)
    );

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const ledgerData = snapshot.docs.map(doc => ({ ...doc.data() } as WalletLedgerEntry));
      setLedger(ledgerData);
      setLoadingLedger(false);
    }, (error) => {
      console.error("Failed to fetch wallet ledger:", error);
      setLoadingLedger(false);
    });

    return () => unsubscribe();
  }, [user, firestore]);

  const handleTopup = async (package_gbp: number) => {
    setLoadingTopup(package_gbp);
    try {
      const result = await createTopupSession({ package_usd: package_gbp }); 
      const { checkoutUrl } = result.data as { checkoutUrl: string };
      window.location.href = checkoutUrl;
    } catch (error: any) {
      console.error("Failed to create topup session:", error);
      setLoadingTopup(null);
    }
  };

  if (authLoading) {
    return <div className="flex justify-center p-12"><Loader2 className="animate-spin" /></div>;
  }

  const appUser = user as AppUser;
  const balanceAcu = appUser?.wallet?.totalAcuBalance || 0;
  const balanceGbp = Math.round(balanceAcu * 0.01);

  return (
    <div className="space-y-8 max-w-[1200px] mx-auto">
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="p-6 bg-primary/5 border border-primary/20 rounded-none relative overflow-hidden">
            <div className="absolute top-0 right-0 p-4 opacity-5 pointer-events-none">
                <Zap size={100} />
            </div>
            <div className="flex items-start gap-4">
                <div className="p-3 bg-primary text-white"><ShieldCheck /></div>
                <div>
                    <h3 className="text-[10px] font-black uppercase tracking-[0.2em] text-primary mb-1">Commercial Protocol V5</h3>
                    <p className="text-xs font-bold leading-relaxed max-w-2xl text-foreground/80 uppercase">
                        Strategic AI Commands are monetised via whole-number capital nodes. Integer Sovereignty Standard active.
                    </p>
                </div>
            </div>
        </motion.div>

        <div className="grid md:grid-cols-3 gap-6">
            <Card className="bg-[#020617] text-white border-none shadow-2xl rounded-none flex flex-col justify-center p-8">
                <p className="text-[10px] font-bold uppercase tracking-[0.3em] opacity-40 mb-4 text-primary-foreground/60">Node Credits</p>
                <div className="flex items-baseline gap-2">
                    <h2 className="text-5xl font-black tracking-tighter">{Math.round(balanceAcu).toLocaleString()}</h2>
                    <span className="text-primary font-black text-xl tracking-widest">ACU</span>
                </div>
                <p className="text-[10px] font-mono opacity-60 mt-4 uppercase">Capital Value: {formatCurrency(balanceGbp, 'GBP')}</p>
            </Card>

            <Card className="md:col-span-2 border-primary/10 bg-white shadow-md rounded-none relative">
                <CardHeader>
                    <CardTitle className="text-[10px] font-black uppercase tracking-[0.2em]">Re-Capitalise Node</CardTitle>
                    <CardDescription className="text-[10px] font-bold uppercase">100 ACU = £1 Strategic Capital (Integer Only)</CardDescription>
                </CardHeader>
                <CardContent className="flex flex-wrap gap-4">
                    {PACKAGES.map(pkg => (
                        <Button 
                            key={pkg.gbp} 
                            onClick={() => handleTopup(pkg.gbp)} 
                            disabled={!!loadingTopup}
                            className="h-16 px-6 bg-background border-2 border-primary/20 text-foreground hover:bg-primary hover:text-white rounded-none transition-all flex flex-col items-center justify-center min-w-[220px]"
                        >
                            {loadingTopup === pkg.gbp ? <Loader2 className="h-4 w-4 animate-spin mb-1" /> : <PlusCircle className="h-4 w-4 text-primary mb-1" />}
                            <span className="font-black text-[11px] uppercase tracking-widest">{pkg.label}</span>
                            <span className="font-mono text-xs font-bold">{pkg.acu.toLocaleString()} ACU / {formatCurrency(pkg.gbp, 'GBP')}</span>
                        </Button>
                    ))}
                </CardContent>
            </Card>
        </div>

        <Card className="border-primary/5 shadow-xl rounded-none">
            <CardHeader className="bg-secondary/20 border-b border-border/50 py-3">
                <CardTitle className="text-[10px] font-black uppercase tracking-[0.2em]">Telemetry: Strategic Flow</CardTitle>
            </CardHeader>
            <CardContent className="p-0">
                <Table>
                    <TableHeader className="bg-muted/50">
                        <TableRow>
                            <TableHead className="text-[10px] font-black uppercase tracking-widest">Cycle</TableHead>
                            <TableHead className="text-[10px] font-black uppercase tracking-widest text-center">Protocol</TableHead>
                            <TableHead className="text-[10px] font-black uppercase tracking-widest text-right">Delta</TableHead>
                            <TableHead className="text-[10px] font-black uppercase tracking-widest text-right">Balance Node</TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {loadingLedger ? (
                            <TableRow><TableCell colSpan={4} className="h-24 text-center"><Loader2 className="animate-spin mx-auto text-primary" /></TableCell></TableRow>
                        ) : ledger.length === 0 ? (
                            <TableRow><TableCell colSpan={4} className="h-24 text-center text-[10px] font-bold uppercase opacity-40">No activity ingested.</TableCell></TableRow>
                        ) : (
                            ledger.map(entry => {
                                const typeInfo = transactionTypes[entry.type] || { icon: ArrowUpRight, style: '' };
                                const Icon = typeInfo.icon;
                                return (
                                    <TableRow key={entry.ledgerId} className="hover:bg-primary/5 transition-colors">
                                        <TableCell className="text-[11px] font-bold text-muted-foreground">{entry.createdAt ? format(new Date(entry.createdAt._seconds * 1000), 'MMM dd, HH:mm') : '-'}</TableCell>
                                        <TableCell className="text-center">
                                            <div className="inline-flex items-center gap-2 px-2 py-0.5 bg-secondary border border-border">
                                                <Icon className={`w-3 h-3 ${typeInfo.style}`} />
                                                <span className="text-[9px] font-black uppercase tracking-widest">{entry.type.replace('_', ' ')}</span>
                                            </div>
                                        </TableCell>
                                        <TableCell className={`text-right font-mono text-[11px] font-black ${entry.acuAmount > 0 ? 'text-green-600' : 'text-red-600'}`}>
                                            {entry.acuAmount > 0 ? '+' : ''}{Math.round(entry.acuAmount).toLocaleString()}
                                        </TableCell>
                                        <TableCell className="text-right font-mono text-[11px] font-black">{Math.round(entry.balanceAfter).toLocaleString()} ACU</TableCell>
                                    </TableRow>
                                );
                            })
                        )}
                    </TableBody>
                </Table>
            </CardContent>
        </Card>
    </div>
  );
}
