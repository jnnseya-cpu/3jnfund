
'use client';

import { useEffect, useState } from 'react';
import { useAuth } from '@/firebase';
import type { User as AppUser, WalletLedgerEntry } from '@/lib/types';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { format } from 'date-fns';
import { getFunctions, httpsCallable } from 'firebase/functions';
import { Loader2, ArrowUpRight, ArrowDownLeft, Gift, PlusCircle } from 'lucide-react';
import { collection, query, where, orderBy, limit, onSnapshot, type Firestore } from 'firebase/firestore';
import { useFirestore } from '@/firebase/client-provider';

const formatCurrency = (amount: number, currency = 'USD') => {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency,
  }).format(amount);
};

const transactionTypes: Record<string, { icon: React.ElementType, style: string }> = {
  WELCOME_BONUS: { icon: Gift, style: 'text-green-600' },
  PROMO_GRANT: { icon: Gift, style: 'text-green-600' },
  PAYMENT_CREDIT: { icon: PlusCircle, style: 'text-green-600' },
  ADMIN_CREDIT: { icon: PlusCircle, style: 'text-green-600' },
  AI_DEBIT: { icon: ArrowUpRight, style: 'text-red-600' },
  REVERSAL: { icon: ArrowDownLeft, style: 'text-blue-600' },
};

export default function WalletPage() {
  const { user, loading: authLoading, refreshUser } = useAuth();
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

  const handleTopup = async (package_usd: number) => {
    setLoadingTopup(package_usd);
    try {
      const result = await createTopupSession({ package_usd });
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
  const balanceUsd = (appUser?.wallet?.balance_acu || 0) * 0.01;

  return (
    <div className="space-y-6">
        <Card>
            <CardHeader>
                <CardTitle>My ACU Wallet</CardTitle>
                <CardDescription>Your AI Credit Unit balance and transaction history.</CardDescription>
            </CardHeader>
            <CardContent className="grid md:grid-cols-3 gap-6">
                <Card className="md:col-span-1">
                    <CardHeader>
                        <CardTitle className="text-lg">Current Balance</CardTitle>
                    </CardHeader>
                    <CardContent>
                        <p className="text-4xl font-bold">{appUser?.wallet?.balance_acu.toLocaleString() || 0} ACU</p>
                        <p className="text-muted-foreground">~ {formatCurrency(balanceUsd)}</p>
                    </CardContent>
                </Card>
                <Card className="md:col-span-2">
                    <CardHeader>
                         <CardTitle className="text-lg">Top-up ACU Balance</CardTitle>
                         <CardDescription>100 ACU = $1.00 USD</CardDescription>
                    </CardHeader>
                    <CardContent className="flex flex-wrap gap-4">
                        {[3, 6, 9].map(pkg => (
                            <Button key={pkg} onClick={() => handleTopup(pkg)} disabled={!!loadingTopup}>
                                {loadingTopup === pkg ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <PlusCircle className="mr-2 h-4 w-4"/>}
                                Buy {pkg * 100} ACU for {formatCurrency(pkg)}
                            </Button>
                        ))}
                    </CardContent>
                </Card>
            </CardContent>
        </Card>

        <Card>
            <CardHeader>
                <CardTitle>Transaction History</CardTitle>
            </CardHeader>
            <CardContent>
                <Table>
                    <TableHeader><TableRow><TableHead>Date</TableHead><TableHead>Type</TableHead><TableHead>Amount (ACU)</TableHead><TableHead className="text-right">Balance After</TableHead></TableRow></TableHeader>
                    <TableBody>
                        {loadingLedger ? (
                            <TableRow><TableCell colSpan={4} className="h-24 text-center"><Loader2 className="animate-spin mx-auto" /></TableCell></TableRow>
                        ) : ledger.length === 0 ? (
                            <TableRow><TableCell colSpan={4} className="h-24 text-center">No transactions yet.</TableCell></TableRow>
                        ) : (
                            ledger.map(entry => {
                                const typeInfo = transactionTypes[entry.type] || { icon: ArrowUpRight, style: '' };
                                const Icon = typeInfo.icon;
                                return (
                                    <TableRow key={entry.ledgerId}>
                                        <TableCell>{entry.createdAt ? format(new Date(entry.createdAt._seconds * 1000), 'PPP p') : '-'}</TableCell>
                                        <TableCell>
                                            <div className="flex items-center gap-2">
                                                <Icon className={`w-4 h-4 ${typeInfo.style}`} />
                                                <span className="font-medium">{entry.type.replace('_', ' ')}</span>
                                            </div>
                                        </TableCell>
                                        <TableCell className={`font-mono ${entry.acuAmount > 0 ? 'text-green-600' : 'text-red-600'}`}>
                                            {entry.acuAmount > 0 ? '+' : ''}{entry.acuAmount.toLocaleString()}
                                        </TableCell>
                                        <TableCell className="text-right font-mono">{entry.balanceAfter.toLocaleString()} ACU</TableCell>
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
