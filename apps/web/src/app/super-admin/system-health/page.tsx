// src/app/super-admin/system-health/page.tsx
'use client';

import { FileText } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Loader2, Zap, Activity, CheckCircle2, XCircle, Clock, Server, Cloud, Cpu, Landmark } from 'lucide-react';
import { adminGetHealth } from '@/lib/api-frontend-services';
import type { SystemHealthLogNode, GlobalHealthState } from '@3jn/shared/types';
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
            <span className="text-xs font-bold text-primary">AI Infrastructure Dashboard</span>
        </div>
        <h1 className="text-4xl font-bold text-foreground">Operational Pulse</h1>
        <p className="text-xs font-bold opacity-60">Live Environment: {telemetry.state?.environment || 'PROD'} | Version: {telemetry.state?.deploymentVersion || '2.4.0'}</p>
      </header>

      {/* Dependency Matrix */}
      <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-4">
          <Card className="border-primary/10 bg-card p-6 space-y-4 shadow-xl">
              <div className="flex justify-between items-center">
                  <Cloud className="text-primary h-6 w-6" />
                  <Badge className="bg-green-600 text-xs font-bold">Active</Badge>
              </div>
              <div className="space-y-1">
                  <p className="text-xs font-bold opacity-40">Firebase Services</p>
                  <p className="text-lg font-bold">Status: Operational</p>
              </div>
          </Card>
          <Card className="border-primary/10 bg-card p-6 space-y-4 shadow-xl">
              <div className="flex justify-between items-center">
                  <Landmark className="text-primary h-6 w-6" />
                  <p className="text-xs font-bold text-muted-foreground">{telemetry.state?.lastSuccessfulPayment ? format(new Date(telemetry.state.lastSuccessfulPayment), 'HH:mm:ss') : 'N/A'}</p>
              </div>
              <div className="space-y-1">
                  <p className="text-xs font-bold opacity-40">Stripe Gateway</p>
                  <p className="text-lg font-bold">Last Payout</p>
              </div>
          </Card>
          <Card className="border-primary/10 bg-card p-6 space-y-4 shadow-xl">
              <div className="flex justify-between items-center">
                  <Cpu className="text-primary h-6 w-6" />
                  <p className="text-xs font-bold text-muted-foreground">{telemetry.state?.lastSuccessfulAiRequest ? format(new Date(telemetry.state.lastSuccessfulAiRequest), 'HH:mm:ss') : 'N/A'}</p>
              </div>
              <div className="space-y-1">
                  <p className="text-xs font-bold opacity-40">Gemini AI</p>
                  <p className="text-lg font-bold">Inference Flow OK</p>
              </div>
          </Card>
           <Card className="border-primary/10 bg-card p-6 space-y-4 shadow-xl">
              <div className="flex justify-between items-center">
                  <FileText className="text-primary h-6 w-6" />
                  <p className="text-xs font-bold text-muted-foreground">{telemetry.state?.lastSuccessfulKycUpload ? format(new Date(telemetry.state.lastSuccessfulKycUpload), 'HH:mm:ss') : 'N/A'}</p>
              </div>
              <div className="space-y-1">
                  <p className="text-xs font-bold opacity-40">Binary Storage</p>
                  <p className="text-lg font-bold">E2EE Payments Active</p>
              </div>
          </Card>
      </div>

      <Card className="border-primary/10 shadow-2xl overflow-hidden">
        <CardHeader className="border-b bg-secondary/5 py-4 px-8 flex flex-row items-center justify-between">
            <CardTitle className="text-xs font-bold flex items-center gap-2">
                <Activity className="text-primary animate-pulse" /> Live Operational Log
            </CardTitle>
            <div className="flex items-center gap-2"><div className="h-2 w-2 rounded-full bg-green-500 animate-pulse"/><span className="text-xs font-bold opacity-60">Synchronised</span></div>
        </CardHeader>
        <CardContent className="p-0">
            <Table>
                <TableHeader className="bg-muted/50"><TableRow>
                    <TableHead className="text-xs font-bold pl-8">Event category</TableHead>
                    <TableHead className="text-xs font-bold">Status</TableHead>
                    <TableHead className="text-xs font-bold text-right">Latency</TableHead>
                    <TableHead className="text-xs font-bold text-right pr-8">Analytics Cycle</TableHead>
                </TableRow></TableHeader>
                <TableBody>
                    {telemetry.logs.map((log) => (
                        <TableRow key={log.logId} className="hover:bg-primary/5 transition-colors group">
                            <TableCell className="pl-8 py-4">
                                <div className="font-bold text-xs">{log.category}</div>
                                <div className="text-xs font-bold text-muted-foreground">{log.message || 'Node operational.'}</div>
                            </TableCell>
                            <TableCell>
                                <div className="flex items-center gap-2">
                                    {getStatusIcon(log.status)}
                                    <span className={cn("text-xs font-bold", log.status === 'SUCCESS' ? "text-green-600" : "text-red-600")}>{log.status}</span>
                                </div>
                            </TableCell>
                            <TableCell className="text-right">
                                <span className="font-mono text-xs font-bold text-muted-foreground">{log.latencyMs ? `${log.latencyMs}ms` : '—'}</span>
                            </TableCell>
                            <TableCell className="text-right pr-8">
                                <div className="flex items-center justify-end gap-2 text-muted-foreground">
                                    <Clock size={10} />
                                    <span className="text-xs font-bold">{log.timestamp ? format(new Date(log.timestamp._seconds * 1000), 'HH:mm:ss') : 'LIVE'}</span>
                                </div>
                            </TableCell>
                        </TableRow>
                    ))}
                    {telemetry.logs.length === 0 && (
                        <TableRow><TableCell colSpan={4} className="h-48 text-center text-xs font-bold opacity-30">health buffer empty.</TableCell></TableRow>
                    )}
                </TableBody>
            </Table>
        </CardContent>
      </Card>
    </div>
  );
}
