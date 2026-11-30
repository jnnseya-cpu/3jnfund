// src/app/dashboard/admin/investments/page.tsx
'use client';

import React, { useEffect, useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Loader2, DollarSign, History, Search } from 'lucide-react';
import { adminGetInvestmentLedger } from '@/lib/api-frontend-services';
import { formatCurrency } from '@/lib/utils';
import type { InvestmentNode } from '@/lib/types';
import { Input } from '@/components/ui/input';

export default function InvestmentLedgerPage() {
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
            <span className="text-[10px] font-black uppercase tracking-[0.3em] text-primary">Global Capital Flow Active</span>
        </div>
        <CardTitle className="text-3xl font-black uppercase tracking-tighter">Investment Ledger</CardTitle>
        <CardDescription className="text-xs font-bold uppercase tracking-widest opacity-60">Immutable record of all sovereign capital transit nodes.</CardDescription>
      </CardHeader>

      <Card className="rounded-none border-primary/10 shadow-2xl">
        <CardHeader className="border-b bg-secondary/10 flex flex-row items-center justify-between py-4">
            <div className="flex items-center gap-4 flex-1">
                <Search className="h-4 w-4 text-muted-foreground" />
                <Input 
                    placeholder="Search by Asset or Stakeholder Node ID..." 
                    className="rounded-none border-none bg-transparent text-[11px] font-bold uppercase tracking-widest max-w-md focus-visible:ring-0"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                />
            </div>
        </CardHeader>
        <CardContent className="p-0">
            <Table>
                <TableHeader className="bg-muted/50"><TableRow>
                    <TableHead className="text-[9px] font-black uppercase tracking-widest pl-8">Specification</TableHead>
                    <TableHead className="text-[9px] font-black uppercase tracking-widest">Stakeholder</TableHead>
                    <TableHead className="text-[9px] font-black uppercase tracking-widest">Status node</TableHead>
                    <TableHead className="text-[9px] font-black uppercase tracking-widest text-right">Commitment</TableHead>
                    <TableHead className="text-[9px] font-black uppercase tracking-widest text-right pr-8">Fee (2%)</TableHead>
                </TableRow></TableHeader>
                <TableBody>
                    {loading ? (
                        <TableRow><TableCell colSpan={5} className="text-center h-48"><Loader2 className="animate-spin mx-auto text-primary" /></TableCell></TableRow>
                    ) : filtered.length > 0 ? filtered.map((inv) => (
                        <TableRow key={inv.id} className="hover:bg-primary/5 transition-colors">
                            <TableCell className="pl-8">
                                <div className="font-black text-xs uppercase tracking-tight">{inv.project?.title || 'Unknown Asset'}</div>
                                <div className="text-[9px] font-bold text-muted-foreground uppercase">{inv.project?.type} NODE</div>
                            </TableCell>
                            <TableCell>
                                <div className="text-[10px] font-black uppercase tracking-tight">ID: {inv.investorId.slice(0,12)}</div>
                            </TableCell>
                            <TableCell>
                                <Badge className="rounded-none text-[8px] font-black uppercase tracking-widest">{inv.status}</Badge>
                            </TableCell>
                            <TableCell className="text-right font-black text-xs">{formatCurrency(inv.investmentAmount)}</TableCell>
                            <TableCell className="text-right pr-8 font-black text-xs text-muted-foreground">{formatCurrency(inv.investorProcessingFeeAmount ?? 0)}</TableCell>
                        </TableRow>
                    )) : (<TableRow><TableCell colSpan={5} className="h-48 text-center text-[10px] font-bold uppercase opacity-30">No investment nodes detected.</TableCell></TableRow>)}
                </TableBody>
            </Table>
        </CardContent>
      </Card>
    </div>
  );
}
