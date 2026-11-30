// src/app/dashboard/admin/ai-costs/page.tsx
'use client';

import React, { useEffect, useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Loader2, Zap, Cpu, DollarSign, Activity } from 'lucide-react';
import { adminGetAiMetrics } from '@/lib/api-frontend-services';
import type { AiRequestNode } from '@/lib/types';
import { formatCurrency } from '@/lib/utils';

export default function AiCostsPage() {
  const [requests, setRequests] = useState<AiRequestNode[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
        try {
            const data = await adminGetAiMetrics();
            setRequests(data.requests || []);
        } catch (e) {
            console.error(e);
        } finally {
            setLoading(false);
        }
    }
    load();
  }, []);

  const totalCost = requests.reduce((sum, r) => sum + (r.providerCost || 0), 0);
  const totalAcu = requests.reduce((sum, r) => sum + (r.acuCharged || 0), 0);
  const profitMargin = totalAcu > 0 ? ((totalAcu * 0.01 - totalCost) / (totalAcu * 0.01)) * 100 : 0;

  return (
    <div className="space-y-10">
      <CardHeader className="p-0">
        <div className="flex items-center gap-3 mb-2">
            <Zap className="text-primary h-5 w-5 animate-pulse" />
            <span className="text-[10px] font-black uppercase tracking-[0.3em] text-primary">Intelligence Monetization Engine</span>
        </div>
        <CardTitle className="text-4xl font-black uppercase tracking-tighter">AI Metrics Command</CardTitle>
      </CardHeader>

      <div className="grid gap-6 md:grid-cols-3">
          <Card className="bg-[#020617] text-white border-none rounded-none p-8">
              <p className="text-[9px] font-black uppercase tracking-widest opacity-40 mb-4">Total Consumption</p>
              <div className="text-4xl font-black tracking-tighter">{totalAcu.toLocaleString()} ACU</div>
              <p className="text-[9px] font-mono opacity-50 mt-2 uppercase">VALUE: {formatCurrency(totalAcu * 0.01)}</p>
          </Card>
          <Card className="rounded-none border-primary/10 p-8">
              <p className="text-[9px] font-black uppercase tracking-widest opacity-40 mb-4 text-muted-foreground">Provider Overhead</p>
              <div className="text-4xl font-black tracking-tighter text-red-600">{formatCurrency(totalCost)}</div>
              <p className="text-[9px] font-bold text-red-600 mt-2 uppercase">100% WHOLE NUMBER NODES</p>
          </Card>
          <Card className="rounded-none border-primary/10 p-8">
              <p className="text-[9px] font-black uppercase tracking-widest opacity-40 mb-4 text-muted-foreground">Operational Alpha</p>
              <div className="text-4xl font-black tracking-tighter text-green-600">{profitMargin.toFixed(1)}%</div>
              <p className="text-[9px] font-bold text-green-600 mt-2 uppercase">3X MARKUP PROTOCOL ACTIVE</p>
          </Card>
      </div>

      <Card className="rounded-none border-primary/10 shadow-2xl">
        <CardHeader className="border-b bg-secondary/5 py-4 px-8">
            <CardTitle className="text-xs font-black uppercase tracking-[0.2em] flex items-center gap-2"><Activity className="text-primary"/> Forensic Intelligence Log</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
            <Table>
                <TableHeader className="bg-muted/30"><TableRow>
                    <TableHead className="text-[9px] font-black uppercase tracking-widest pl-8">Agent Feature</TableHead>
                    <TableHead className="text-[9px] font-black uppercase tracking-widest">Model node</TableHead>
                    <TableHead className="text-[9px] font-black uppercase tracking-widest text-right">Tokens (In/Out)</TableHead>
                    <TableHead className="text-[9px] font-black uppercase tracking-widest text-right">Cost</TableHead>
                    <TableHead className="text-[9px] font-black uppercase tracking-widest text-right pr-8">Charged (ACU)</TableHead>
                </TableRow></TableHeader>
                <TableBody>
                    {loading ? (
                        <TableRow><TableCell colSpan={5} className="text-center h-48"><Loader2 className="animate-spin mx-auto text-primary" /></TableCell></TableRow>
                    ) : requests.length > 0 ? requests.map((req, i) => (
                        <TableRow key={i} className="hover:bg-primary/5 transition-colors">
                            <TableCell className="pl-8">
                                <div className="font-black text-xs uppercase tracking-tight">{req.feature.replace(/_/g, ' ')}</div>
                                <div className="text-[9px] font-bold text-muted-foreground uppercase">{req.status}</div>
                            </TableCell>
                            <TableCell><Badge variant="outline" className="rounded-none border-primary/20 text-[9px] font-black uppercase tracking-widest">{req.model}</Badge></TableCell>
                            <TableCell className="text-right font-mono text-[10px] font-bold">{req.inputTokens} / {req.outputTokens}</TableCell>
                            <TableCell className="text-right font-black text-xs text-red-600">{formatCurrency(req.providerCost)}</TableCell>
                            <TableCell className="text-right pr-8 font-black text-xs text-primary">{req.acuCharged.toLocaleString()}</TableCell>
                        </TableRow>
                    )) : (<TableRow><TableCell colSpan={5} className="h-48 text-center text-[10px] font-bold uppercase opacity-30">No intelligence nodes consumed.</TableCell></TableRow>)}
                </TableBody>
            </Table>
        </CardContent>
      </Card>
    </div>
  );
}
