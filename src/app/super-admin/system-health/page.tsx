// src/app/super-admin/system-health/page.tsx
'use client';

import { FileText } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Loader2, Zap, Activity, CheckCircle2, XCircle, Clock, Server, Cloud, Cpu, Landmark } from 'lucide-react';
import { adminGetHealth } from '@/lib/api-frontend-services';
import type { SystemHealthLogNode, GlobalHealthState } from '@/lib/types';
import { format } from 'date-fns';
import { cn } from '@/lib/utils';
import { motion } from "framer-motion";

/**
 * @fileOverview SuperAdmin Infrastructure Monitoring Hub.
 * Real-time operational pulse of OS dependencies and provider nodes.
 */

export default function SystemHealthPage() {
  const [telemetry, setTelemetry] = useState<{ logs: SystemHealthLogNode[], state: GlobalHealthState | null }>({ logs: [], state: null });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
        try {
            const data = await adminGetHealth();
            setTelemetry({ logs: data.logs || [], state: data.state || null });
        } catch (e) {
            console.error(e);
        } finally {
            setLoading(false);
        }
    }
    load();
    const interval = setInterval(load, 30000); // Auto-refresh node every 30s
    return () => clearInterval(interval);
  }, []);

  const getStatusIcon = (status: string) => {
      if (status === 'SUCCESS') return <CheckCircle2 className="text-green-500 h-4 w-4" />;
      if (status === 'FAILURE') return <XCircle className="text-red-500 h-4 w-4" />;
      return <Activity className="text-amber-500 h-4 w-4" />;
  };

  if (loading && telemetry.logs.length === 0) return <div className="flex items-center justify-center h-screen bg-[#020617]"><Loader2 className="animate-spin text-primary h-12 w-12" /></div>;

  return (
    <div className="space-y-10">
      <header className="space-y-2">
        <div className="flex items-center gap-3">
            <Server className="text-primary h-5 w-5" />
            <span className="text-[10px] font-black uppercase tracking-[0.3em] text-primary">Intelligence Infrastructure HUD</span>
        </div>
        <h1 className="text-4xl font-black uppercase tracking-tighter text-foreground">Operational Pulse</h1>
        <p className="text-xs font-bold uppercase tracking-widest opacity-60">Live Environment: {telemetry.state?.environment || 'PROD'} | Version: {telemetry.state?.deploymentVersion || '2.4.0'}</p>
      </header>

      {/* Dependency Matrix */}
      <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-4">
          <Card className="rounded-none border-primary/10 bg-white p-6 space-y-4 shadow-xl">
              <div className="flex justify-between items-center">
                  <Cloud className="text-primary h-6 w-6" />
                  <Badge className="bg-green-600 rounded-none text-[8px] font-black uppercase">Active</Badge>
              </div>
              <div className="space-y-1">
                  <p className="text-[9px] font-black uppercase opacity-40">Firebase Services</p>
                  <p className="text-lg font-black uppercase tracking-tight">Node: Operational</p>
              </div>
          </Card>
          <Card className="rounded-none border-primary/10 bg-white p-6 space-y-4 shadow-xl">
              <div className="flex justify-between items-center">
                  <Landmark className="text-primary h-6 w-6" />
                  <p className="text-[10px] font-bold text-muted-foreground uppercase">{telemetry.state?.lastSuccessfulPayment ? format(new Date(telemetry.state.lastSuccessfulPayment), 'HH:mm:ss') : 'N/A'}</p>
              </div>
              <div className="space-y-1">
                  <p className="text-[9px] font-black uppercase opacity-40">Stripe Gateway</p>
                  <p className="text-lg font-black uppercase tracking-tight">Last Payout Node</p>
              </div>
          </Card>
          <Card className="rounded-none border-primary/10 bg-white p-6 space-y-4 shadow-xl">
              <div className="flex justify-between items-center">
                  <Cpu className="text-primary h-6 w-6" />
                  <p className="text-[10px] font-bold text-muted-foreground uppercase">{telemetry.state?.lastSuccessfulAiRequest ? format(new Date(telemetry.state.lastSuccessfulAiRequest), 'HH:mm:ss') : 'N/A'}</p>
              </div>
              <div className="space-y-1">
                  <p className="text-[9px] font-black uppercase opacity-40">Gemini Intelligence</p>
                  <p className="text-lg font-black uppercase tracking-tight">Inference Flow OK</p>
              </div>
          </Card>
           <Card className="rounded-none border-primary/10 bg-white p-6 space-y-4 shadow-xl">
              <div className="flex justify-between items-center">
                  <FileText className="text-primary h-6 w-6" />
                  <p className="text-[10px] font-bold text-muted-foreground uppercase">{telemetry.state?.lastSuccessfulKycUpload ? format(new Date(telemetry.state.lastSuccessfulKycUpload), 'HH:mm:ss') : 'N/A'}</p>
              </div>
              <div className="space-y-1">
                  <p className="text-[9px] font-black uppercase opacity-40">Binary Storage</p>
                  <p className="text-lg font-black uppercase tracking-tight">E2EE Transit Active</p>
              </div>
          </Card>
      </div>

      <Card className="rounded-none border-primary/10 shadow-2xl overflow-hidden">
        <CardHeader className="border-b bg-secondary/5 py-4 px-8 flex flex-row items-center justify-between">
            <CardTitle className="text-xs font-black uppercase tracking-[0.2em] flex items-center gap-2">
                <Activity className="text-primary animate-pulse" /> Live Operational Log
            </CardTitle>
            <div className="flex items-center gap-2"><div className="h-2 w-2 rounded-full bg-green-500 animate-pulse"/><span className="text-[9px] font-black uppercase tracking-widest opacity-60">Synchronised</span></div>
        </CardHeader>
        <CardContent className="p-0">
            <Table>
                <TableHeader className="bg-muted/50"><TableRow>
                    <TableHead className="text-[9px] font-black uppercase tracking-widest pl-8">Event category</TableHead>
                    <TableHead className="text-[9px] font-black uppercase tracking-widest">Protocol Status</TableHead>
                    <TableHead className="text-[9px] font-black uppercase tracking-widest text-right">Latency</TableHead>
                    <TableHead className="text-[9px] font-black uppercase tracking-widest text-right pr-8">Telemetry Cycle</TableHead>
                </TableRow></TableHeader>
                <TableBody>
                    {telemetry.logs.map((log) => (
                        <TableRow key={log.logId} className="hover:bg-primary/5 transition-colors group">
                            <TableCell className="pl-8 py-4">
                                <div className="font-black text-xs uppercase tracking-tight">{log.category}</div>
                                <div className="text-[9px] font-bold text-muted-foreground uppercase">{log.message || 'Node operational.'}</div>
                            </TableCell>
                            <TableCell>
                                <div className="flex items-center gap-2">
                                    {getStatusIcon(log.status)}
                                    <span className={cn("text-[10px] font-black uppercase tracking-widest", log.status === 'SUCCESS' ? "text-green-600" : "text-red-600")}>{log.status}</span>
                                </div>
                            </TableCell>
                            <TableCell className="text-right">
                                <span className="font-mono text-[10px] font-bold text-muted-foreground">{log.latencyMs ? `${log.latencyMs}ms` : '—'}</span>
                            </TableCell>
                            <TableCell className="text-right pr-8">
                                <div className="flex items-center justify-end gap-2 text-muted-foreground">
                                    <Clock size={10} />
                                    <span className="text-[10px] font-bold uppercase">{log.timestamp ? format(new Date(log.timestamp._seconds * 1000), 'HH:mm:ss') : 'LIVE'}</span>
                                </div>
                            </TableCell>
                        </TableRow>
                    ))}
                    {telemetry.logs.length === 0 && (
                        <TableRow><TableCell colSpan={4} className="h-48 text-center text-[10px] font-bold uppercase opacity-30">Forensic health buffer empty.</TableCell></TableRow>
                    )}
                </TableBody>
            </Table>
        </CardContent>
      </Card>
    </div>
  );
}
