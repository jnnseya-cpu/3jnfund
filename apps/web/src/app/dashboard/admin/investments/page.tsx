// src/app/dashboard/admin/investments/page.tsx
'use client';

import React, { useEffect, useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Loader2, DollarSign, History, Search } from 'lucide-react';
import { adminGetInvestmentLedger } from '@/lib/api-frontend-services';
import { formatCurrency } from '@/lib/utils';
import type { InvestmentNode } from '@3jn/shared/types';
import { Input } from '@/components/ui/input';
import { useT } from '@/lib/i18n';

export default function InvestmentLedgerPage() {
  const t = useT();
  const [investments, setInvestments] = useState<InvestmentNode[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');

  useEffect(() => {
    async function load() {
        try {
            const data = await adminGetInvestmentLedger();
            setInvestments(data.investments || []);
        } catch (e) {
            console.error(e);
        } finally {
            setLoading(false);
        }
    }
    load();
  }, []);

  const filtered = investments.filter(i => 
    i.project?.title?.toLowerCase().includes(search.toLowerCase()) ||
    i.investorId.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="space-y-10">
      <CardHeader className="p-0">
        <div className="flex items-center gap-3 mb-2">
            <div className="h-2 w-2 rounded-full bg-primary animate-pulse" />
            <span className="text-xs font-bold text-primary">{t('Global Capital Flow Active')}</span>
        </div>
        <CardTitle className="text-3xl font-bold">{t('Investments')}</CardTitle>
        <CardDescription className="text-xs font-bold opacity-60">{t('Immutable record of all sovereign capital payments.')}</CardDescription>
      </CardHeader>

      <Card className="border-primary/10 shadow-2xl">
        <CardHeader className="border-b bg-secondary/10 flex flex-row items-center justify-between py-4">
            <div className="flex items-center gap-4 flex-1">
                <Search className="h-4 w-4 text-muted-foreground" />
                <Input 
                    placeholder={t('Search by Asset or Stakeholder ID...')}
                    className="border-none bg-transparent text-xs font-bold max-w-md focus-visible:ring-0"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                />
            </div>
        </CardHeader>
        <CardContent className="p-0">
            <Table>
                <TableHeader className="bg-muted/50"><TableRow>
                    <TableHead className="text-xs font-bold pl-8">{t('Project')}</TableHead>
                    <TableHead className="text-xs font-bold">{t('Stakeholder')}</TableHead>
                    <TableHead className="text-xs font-bold">{t('Status')}</TableHead>
                    <TableHead className="text-xs font-bold text-right">{t('Commitment')}</TableHead>
                    <TableHead className="text-xs font-bold text-right pr-8">{t('Fee (2%)')}</TableHead>
                </TableRow></TableHeader>
                <TableBody>
                    {loading ? (
                        <TableRow><TableCell colSpan={5} className="text-center h-48"><Loader2 className="animate-spin mx-auto text-primary" /></TableCell></TableRow>
                    ) : filtered.length > 0 ? filtered.map((inv) => (
                        <TableRow key={inv.id} className="hover:bg-primary/5 transition-colors">
                            <TableCell className="pl-8">
                                <div className="font-bold text-xs">{inv.project?.title || t('Unknown Asset')}</div>
                                <div className="text-xs font-bold text-muted-foreground">{t('{type} NODE', { type: inv.project?.type ?? '' })}</div>
                            </TableCell>
                            <TableCell>
                                <div className="text-xs font-bold">{t('ID:')} {inv.investorId.slice(0,12)}</div>
                            </TableCell>
                            <TableCell>
                                <Badge className="text-xs font-bold">{t(inv.status)}</Badge>
                            </TableCell>
                            <TableCell className="text-right font-bold text-xs">{formatCurrency(inv.investmentAmount)}</TableCell>
                            <TableCell className="text-right pr-8 font-bold text-xs text-muted-foreground">{formatCurrency(inv.investorProcessingFeeAmount ?? 0)}</TableCell>
                        </TableRow>
                    )) : (<TableRow><TableCell colSpan={5} className="h-48 text-center text-xs font-bold opacity-30">{t('No investment detected.')}</TableCell></TableRow>)}
                </TableBody>
            </Table>
        </CardContent>
      </Card>
    </div>
  );
}
