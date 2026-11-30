// src/app/dashboard/admin/stripe/page.tsx
'use client';

import React, { useEffect, useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Loader2, Landmark, ShieldCheck, AlertCircle, RefreshCw } from 'lucide-react';
import { adminGetStripeMonitor } from '@/lib/api-frontend-services';
import { Button } from '@/components/ui/button';

export default function StripeMonitorPage() {
  const [accounts, setAccounts] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  async function load() {
    setLoading(true);
    try {
        const data = await adminGetStripeMonitor();
        setAccounts(data.accounts || []);
    } catch (e) {
        console.error(e);
    } finally {
        setLoading(false);
    }
  }

  useEffect(() => { load(); }, []);

  return (
    <div className="space-y-10">
      <header className="flex items-center justify-between">
          <div className="space-y-2">
            <div className="flex items-center gap-3">
                <Landmark className="text-primary h-5 w-5" />
                <span className="text-[10px] font-black uppercase tracking-[0.3em] text-primary">Stripe Infrastructure Node</span>
            </div>
            <h1 className="text-4xl font-black uppercase tracking-tighter">Payout Monitor</h1>
          </div>
          <Button variant="outline" className="rounded-none font-black text-[10px] uppercase h-10 px-6" onClick={load}>
            <RefreshCw className="mr-2 h-3.5 w-3.5" /> Refresh Telemetry
          </Button>
      </header>

      <Card className="rounded-none border-primary/10 shadow-2xl overflow-hidden">
        <CardContent className="p-0">
            <Table>
                <TableHeader className="bg-muted/50"><TableRow>
                    <TableHead className="text-[9px] font-black uppercase tracking-widest pl-8">Stakeholder Node</TableHead>
                    <TableHead className="text-[9px] font-black uppercase tracking-widest">Connect Node ID</TableHead>
                    <TableHead className="text-[9px] font-black uppercase tracking-widest">Protocol Status</TableHead>
                    <TableHead className="text-[9px] font-black uppercase tracking-widest text-center pr-8">Disbursement</TableHead>
                </TableRow></TableHeader>
                <TableBody>
                    {loading ? (
                        <TableRow><TableCell colSpan={4} className="text-center h-48"><Loader2 className="animate-spin mx-auto text-primary" /></TableCell></TableRow>
                    ) : accounts.length > 0 ? accounts.map((acc) => (
                        <TableRow key={acc.accountId} className="hover:bg-primary/5 transition-colors">
                            <TableCell className="pl-8">
                                <div className="font-black text-xs uppercase tracking-tight">{acc.email}</div>
                                <div className="text-[9px] font-bold text-muted-foreground uppercase">UID: {acc.userId.slice(0,12)}</div>
                            </TableCell>
                            <TableCell className="font-mono text-xs">{acc.accountId}</TableCell>
                            <TableCell>
                                <Badge variant={acc.status === 'COMPLETED' ? 'default' : 'secondary'} className="rounded-none text-[8px] font-black uppercase tracking-widest">
                                    {acc.status}
                                </Badge>
                            </TableCell>
                            <TableCell className="text-center pr-8">
                                {acc.payoutBlocked ? (
                                    <Badge variant="destructive" className="rounded-none text-[8px] font-black uppercase tracking-widest h-6 px-3">GATED</Badge>
                                ) : (
                                    <Badge className="bg-green-600 rounded-none text-[8px] font-black uppercase tracking-widest h-6 px-3 text-white">AUTHORIZED</Badge>
                                )}
                            </TableCell>
                        </TableRow>
                    )) : (<TableRow><TableCell colSpan={4} className="h-48 text-center text-[10px] font-bold uppercase opacity-30">No connected account nodes detected.</TableCell></TableRow>)}
                </TableBody>
            </Table>
        </CardContent>
      </Card>
    </div>
  );
}
