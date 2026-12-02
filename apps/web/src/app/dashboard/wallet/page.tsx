'use client';

import { PayMethodPicker, usePayMethods } from '@/components/pay-method';
import { useEffect, useState } from 'react';
import { useAuth } from '@/lib/auth';
import type { User as AppUser, WalletLedgerEntry } from '@3jn/shared/types';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { format } from 'date-fns';
import { dateFnsLocale } from '@/lib/date-locale';
import { Loader2, ArrowUpRight, ArrowDownLeft, Gift, PlusCircle, Zap, ShieldCheck } from 'lucide-react';
import { apiRequest } from '@/lib/api-client';
import { useToast } from '@/hooks/use-toast';
import { motion } from "framer-motion";
import { formatCurrency } from '@/lib/utils';
import { useI18n } from '@/lib/i18n';
import { localeOf } from '@3jn/shared/i18n';

/**
 * @fileOverview Premium ACU Monetization Centre (Integer Core).
 * Standardised node packages: $10, $20, $30.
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
  { usd: 10, acu: 1000, label: "Starter · 1,000 credits" },
  { usd: 20, acu: 2200, label: "Growth · 10% bonus" },
  { usd: 30, acu: 3520, label: "Pro · 17% bonus" }
];

export default function WalletPage() {
  const { t, lang } = useI18n();
  const locale = localeOf(lang);
  const { user, loading: authLoading, refreshUser } = useAuth();
  const { toast } = useToast();
  const [ledger, setLedger] = useState<WalletLedgerEntry[]>([]);
  const [loadingLedger, setLoadingLedger] = useState(true);
  const [loadingTopup, setLoadingTopup] = useState<number | null>(null);
  const [serverBalance, setServerBalance] = useState<number | null>(null);
  /**
   * Always shows the balance the server has now (not the copy saved at sign-in), after first
   * applying any recent paid card checkout that was never credited (e.g. a missed Stripe webhook).
   */
  const loadLedger = async () => {
    try {
      await apiRequest('/wallet/reconcile', { method: 'POST', body: {} }).catch(() => undefined);
      const res = await apiRequest<{ ledger: WalletLedgerEntry[]; balance?: { total: number } }>('/wallet');
      setLedger(res.ledger);
      if (res.balance) setServerBalance(res.balance.total);
      void refreshUser();
    } catch (error) {
      console.error('Failed to fetch wallet ledger:', error);
    } finally {
      setLoadingLedger(false);
    }
  };

  useEffect(() => {
    if (user?.id) loadLedger();
    // Reload when the person changes, not on every refresh of their profile.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  const pay = usePayMethods();

  const handleTopup = async (package_usd: number) => {
    setLoadingTopup(package_usd);
    try {
      const result = await apiRequest<{ checkoutUrl?: string; simulated?: boolean }>('/wallet/topup', { method: 'POST', body: { package_usd, method: pay.method } });
      if (result.checkoutUrl) {
        window.location.href = result.checkoutUrl;
        return;
      }
      await Promise.all([refreshUser(), loadLedger()]);
      toast({ title: t('Credits added'), description: t('Your wallet has been topped up.') });
    } catch (error) {
      toast({ variant: 'destructive', title: t('Top-up failed'), description: error instanceof Error ? t(error.message) : t('Please try again.') });
    }
    setLoadingTopup(null);
  };

  if (authLoading) {
    return <div className="flex justify-center p-12"><Loader2 className="animate-spin" /></div>;
  }

  const appUser = user as AppUser;
  const balanceAcu = serverBalance ?? appUser?.wallet?.totalAcuBalance ?? 0;
  const balanceUsd = Math.round(balanceAcu * 0.01);

  return (
    <div className="space-y-8 max-w-[1200px] mx-auto">
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="p-6 bg-primary/5 border border-primary/20 relative overflow-hidden">
            <div className="absolute top-0 right-0 p-4 opacity-5 pointer-events-none">
                <Zap size={100} />
            </div>
            <div className="flex items-start gap-4">
                <div className="p-3 bg-primary text-primary-foreground"><ShieldCheck /></div>
                <div>
                    <h3 className="text-xs font-bold text-primary mb-1">{t('How AI credits work')}</h3>
                    <p className="text-xs font-bold leading-relaxed max-w-2xl text-foreground/80">
                        {t('Founder AI tools (niche finder, readiness check, projections, pitch writer) use credits. You start with 100 free; the Ask AI assistant is free.')}
                    </p>
                </div>
            </div>
        </motion.div>

        <div className="grid md:grid-cols-3 gap-6">
            <Card className="bg-[#020617] text-white border-none shadow-2xl flex flex-col justify-center p-8">
                <p className="text-xs font-bold opacity-40 mb-4 text-primary-foreground/60">{t('Credits')}</p>
                <div className="flex items-baseline gap-2">
                    <h2 className="text-5xl font-bold">{Math.round(balanceAcu).toLocaleString(locale)}</h2>
                    <span className="text-primary font-bold text-xl">ACU</span>
                </div>
                <p className="text-xs font-mono opacity-60 mt-4">{t('Worth {amount}', { amount: formatCurrency(balanceUsd, 'USD') })}</p>
            </Card>

            <Card className="md:col-span-2 border-primary/10 bg-card shadow-md relative">
                <CardHeader>
                    <CardTitle className="text-xs font-bold">{t('Top up')}</CardTitle>
                    <CardDescription className="text-xs font-bold">{t("100 credits = $1. Bigger packs include bonus credits. The card or mobile-money provider's fee is added on top.")}</CardDescription>
                </CardHeader>
                <CardContent className="flex flex-wrap gap-4">
                    <PayMethodPicker methods={pay.methods} value={pay.method} onChange={pay.setMethod} className="lux w-full rounded-xl bg-transparent" />
                    {PACKAGES.map(pkg => (
                        <Button 
                            key={pkg.usd} 
                            onClick={() => handleTopup(pkg.usd)} 
                            disabled={!!loadingTopup}
                            className="h-16 px-6 bg-background border-2 border-primary/20 text-foreground hover:bg-primary hover:text-primary-foreground transition-all flex flex-col items-center justify-center min-w-[220px]"
                        >
                            {loadingTopup === pkg.usd ? <Loader2 className="h-4 w-4 animate-spin mb-1" /> : <PlusCircle className="h-4 w-4 text-primary mb-1" />}
                            <span className="font-bold text-xs">{t(pkg.label)}</span>
                            <span className="font-mono text-xs font-bold">{pkg.acu.toLocaleString(locale)} ACU / {formatCurrency(pkg.usd, 'USD')}</span>
                            {pay.feeFor(pkg.usd) > 0 && <span className="text-[10px] opacity-60">{t('+ {fee} provider fee', { fee: formatCurrency(pay.feeFor(pkg.usd), 'USD') })}</span>}
                        </Button>
                    ))}
                </CardContent>
            </Card>
        </div>

        <Card className="border-primary/5 shadow-xl">
            <CardHeader className="bg-secondary/20 border-b border-border/50 py-3">
                <CardTitle className="text-xs font-bold">{t('Credit history')}</CardTitle>
            </CardHeader>
            <CardContent className="p-0">
                <Table>
                    <TableHeader className="bg-muted/50">
                        <TableRow>
                            <TableHead className="text-xs font-bold">{t('Date')}</TableHead>
                            <TableHead className="text-xs font-bold text-center">{t('Description')}</TableHead>
                            <TableHead className="text-xs font-bold text-right">{t('Change')}</TableHead>
                            <TableHead className="text-xs font-bold text-right">{t('Balance')}</TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {loadingLedger ? (
                            <TableRow><TableCell colSpan={4} className="h-24 text-center"><Loader2 className="animate-spin mx-auto text-primary" /></TableCell></TableRow>
                        ) : ledger.length === 0 ? (
                            <TableRow><TableCell colSpan={4} className="h-24 text-center text-xs font-bold opacity-40">{t('No activity received.')}</TableCell></TableRow>
                        ) : (
                            ledger.map(entry => {
                                const typeInfo = transactionTypes[entry.type] || { icon: ArrowUpRight, style: '' };
                                const Icon = typeInfo.icon;
                                return (
                                    <TableRow key={entry.ledgerId} className="hover:bg-primary/5 transition-colors">
                                        <TableCell className="text-xs font-bold text-muted-foreground">{entry.createdAt ? format(new Date(entry.createdAt), 'MMM dd, HH:mm', { locale: dateFnsLocale(lang) }) : '-'}</TableCell>
                                        <TableCell className="text-center">
                                            <div className="inline-flex items-center gap-2 px-2 py-0.5 bg-secondary border border-border">
                                                <Icon className={`w-3 h-3 ${typeInfo.style}`} />
                                                <span className="text-xs font-bold">{t(entry.type.replace('_', ' '))}</span>
                                            </div>
                                        </TableCell>
                                        <TableCell className={`text-right font-mono text-[11px] font-black ${entry.acuAmount > 0 ? 'text-green-600' : 'text-red-600'}`}>
                                            {entry.acuAmount > 0 ? '+' : ''}{Math.round(entry.acuAmount).toLocaleString(locale)}
                                        </TableCell>
                                        <TableCell className="text-right font-mono text-xs font-bold">{Math.round(entry.balanceAfter).toLocaleString(locale)} ACU</TableCell>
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
