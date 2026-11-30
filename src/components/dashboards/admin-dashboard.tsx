'use client';

import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import Link from 'next/link';
import { Briefcase, Activity, Zap, Landmark, Bot, ShieldCheck, ArrowRight, TrendingUp, Users, DollarSign, Loader2 } from 'lucide-react';
import { Progress } from '@/components/ui/progress';
import { useEffect, useState } from 'react';
import type { Project, AdminTelemetry, IntelligenceResponse } from '@/lib/types';
import { Skeleton } from '@/components/ui/skeleton';
import { AIResponseBlock } from '@/components/ui/ai-response-block';
import { formatCurrency } from '@/lib/utils';
import { adminGetTelemetry, getPublicProjects } from '@/lib/api-frontend-services';

/**
 * @fileOverview Operational Command Centre V43.
 * Real-time institutional telemetry with zero-decimal precision.
 * Protocol: High-Alpha Administrative HUD.
 */

export default function AdminDashboard() {
  const [telemetry, setTelemetry] = useState<AdminTelemetry | null>(null);
  const [recentProjects, setRecentProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);

  const adminIntelligence: IntelligenceResponse = {
    situation: "Sovereign Intelligence OS nodes synchronized. Capital ingestion cycle optimal.",
    insight: `Total Investment Volume has scaled to ${telemetry ? formatCurrency(telemetry.totalInvestmentVolume || 0) : '...'}.`,
    risk: `${telemetry?.pendingKycCount || 0} Identification nodes awaiting mandatory compliance scan.`,
    recommendation: "Authorize Agentic Audit runs on high-velocity asset pipelines to reduce funding latency.",
    nextAction: "Scan Compliance Queue",
    owner: "ADMIN_HUD",
    deadline: "Live Node",
    confidence: "High"
  };

  useEffect(() => {
    async function fetchOSData() {
        setLoading(true);
        try {
            const [stats, projects] = await Promise.all([
                adminGetTelemetry(),
                getPublicProjects()
            ]);
            setTelemetry(stats);
            setRecentProjects(Array.isArray(projects) ? projects.slice(0, 5) : []);
        } catch (error) {
            console.error("OS_TELEMETRY_FAULT:", error);
        } finally {
            setLoading(false);
        }
    }
    fetchOSData();
  }, []);

  if (loading) return (
    <div className="space-y-10">
        <Skeleton className="h-40 w-full rounded-none" />
        <div className="grid grid-cols-4 gap-6">
            <Skeleton className="h-28 rounded-none" />
            <Skeleton className="h-28 rounded-none" />
            <Skeleton className="h-28 rounded-none" />
            <Skeleton className="h-28 rounded-none" />
        </div>
        <Skeleton className="h-96 w-full rounded-none" />
    </div>
  );

  return (
    <div className="space-y-10">
      <header className="flex flex-col md:flex-row items-center justify-between gap-6 border-b pb-8">
        <div>
          <div className="flex items-center gap-3 mb-2">
              <div className="h-2.5 w-2.5 rounded-full bg-primary animate-pulse" />
              <span className="text-[10px] font-black uppercase tracking-[0.4em] text-primary">Live OS node authorized</span>
          </div>
          <h1 className="text-4xl font-black uppercase tracking-tighter text-foreground">Command HUD</h1>
          <p className="text-xs font-bold uppercase tracking-widest opacity-60">Global Institutional Telemetry</p>
        </div>
        <Button asChild variant="outline" className="rounded-none font-black text-xs h-12 px-8 border-2 uppercase tracking-widest">
            <Link href="/dashboard/admin/approvals">Manage Diligence Queue</Link>
        </Button>
      </header>

      <AIResponseBlock response={adminIntelligence} />

      <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-4">
        <Card className="rounded-none border-none bg-[#020617] text-white shadow-2xl p-8 relative overflow-hidden group">
          <div className="absolute top-0 right-0 p-2 opacity-5 pointer-events-none group-hover:opacity-10 transition-opacity"><Landmark size={80}/></div>
          <p className="text-[9px] font-black uppercase tracking-[0.5em] text-primary mb-4">Total Ingested Node</p>
          <div className="text-3xl font-black tracking-tighter">{formatCurrency(telemetry?.totalInvestmentVolume || 0)}</div>
          <p className="text-[9px] font-mono opacity-50 mt-4 uppercase tracking-widest">Sovereign Capital Transit</p>
        </Card>
        
        <Card className="rounded-none border-primary/10 bg-white p-8">
          <p className="text-[9px] font-black uppercase tracking-[0.3em] opacity-40 mb-4">Stakeholder nodes</p>
          <div className="text-3xl font-black tracking-tighter">{telemetry?.totalUsers || 0} ACTIVE</div>
          <p className="text-[9px] font-bold text-primary mt-4 uppercase tracking-widest">{telemetry?.totalInvestors} Investors | {telemetry?.totalProjectOwners} Owners</p>
        </Card>

        <Card className="rounded-none border-primary/10 bg-white p-8">
          <p className="text-[9px] font-black uppercase tracking-[0.3em] opacity-40 mb-4 text-muted-foreground">Monetisation alpha</p>
          <div className="text-3xl font-black tracking-tighter text-green-600">{formatCurrency(telemetry?.acuRevenue || 0)}</div>
          <p className="text-[9px] font-bold text-muted-foreground mt-4 uppercase tracking-widest">Calculated ACU yield</p>
        </Card>

        <Card className="rounded-none border-primary/10 bg-white p-8">
          <p className="text-[9px] font-black uppercase tracking-[0.3em] opacity-40 mb-4 text-muted-foreground">Compliance queue</p>
          <div className="text-3xl font-black tracking-tighter text-amber-600">{telemetry?.pendingKycCount || 0} PENDING</div>
          <Link href="/dashboard/admin/approvals" className="text-[9px] font-black text-primary mt-4 uppercase tracking-widest flex items-center gap-1 hover:underline">AUTHORIZE ACCESS <ArrowRight size={10}/></Link>
        </Card>
      </div>

      <div className="grid gap-10 lg:grid-cols-3">
        <Card className="lg:col-span-2 rounded-none border-primary/5 shadow-2xl bg-white overflow-hidden">
          <CardHeader className="border-b bg-secondary/5 py-6 px-10">
            <CardTitle className="text-xs font-black uppercase tracking-[0.3em] flex items-center gap-3">
                <Activity size={18} className="text-primary"/> Operational Asset Pipelines
            </CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <Table>
                <TableHeader className="bg-muted/30">
                  <TableRow>
                    <TableHead className="text-[10px] font-black uppercase tracking-widest pl-10">Asset node</TableHead>
                    <TableHead className="text-[10px] font-black uppercase tracking-widest text-center">Protocol</TableHead>
                    <TableHead className="text-[10px] font-black uppercase tracking-widest text-right pr-10">Velocity</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                   {recentProjects.map(p => {
                        const percentage = Math.round(((p.raisedAmount || 0) / (p.fundingTarget || 1)) * 100);
                        return (
                            <TableRow key={p.id} className="hover:bg-primary/5 transition-colors group">
                                <TableCell className="pl-10 py-8">
                                    <div className="font-black text-base uppercase tracking-tight">{p.title}</div>
                                    <div className="text-[9px] font-bold text-muted-foreground uppercase">{p.type} Node</div>
                                </TableCell>
                                <TableCell className="text-center">
                                    <Badge className="rounded-none text-[8px] font-black uppercase tracking-[0.2em] h-6 px-4 bg-slate-100 text-slate-800 border-none">
                                        {p.status?.toUpperCase()}
                                    </Badge>
                                </TableCell>
                                <TableCell className="text-right pr-10">
                                     <div className="flex flex-col gap-2 items-end">
                                        <div className="flex justify-between w-32 text-[10px] font-black uppercase">
                                            <span>{percentage}%</span>
                                            <span>{formatCurrency(p.raisedAmount)}</span>
                                        </div>
                                        <Progress value={percentage} className="h-1 w-32 rounded-none bg-primary/10" indicatorClassName="bg-primary" />
                                     </div>
                                </TableCell>
                            </TableRow>
                        )
                    })}
                    {recentProjects.length === 0 && (
                        <TableRow><TableCell colSpan={3} className="h-48 text-center text-[10px] font-bold uppercase opacity-30">No active assets in discovery.</TableCell></TableRow>
                    )}
                </TableBody>
              </Table>
          </CardContent>
        </Card>

        <div className="space-y-8">
            <Card className="rounded-none border-primary/10 bg-white p-8 space-y-6 shadow-xl relative overflow-hidden">
                <div className="scanning-line absolute inset-0 opacity-10 pointer-events-none"></div>
                <h4 className="text-[10px] font-black uppercase tracking-[0.3em] text-foreground flex items-center gap-2">
                    <Bot size={18} className="text-primary"/> Monetization Node
                </h4>
                <div className="flex flex-col items-center justify-center py-10 border-2 border-dashed border-primary/10 rounded-none bg-secondary/5">
                    <Zap size={48} className="text-primary opacity-20 mb-6" />
                    <div className="text-5xl font-black tracking-tighter text-primary">{telemetry?.acuConsumedToday?.toLocaleString() || 0}</div>
                    <p className="text-[9px] font-black uppercase tracking-[0.4em] opacity-40 mt-4">ACU Consumed Today</p>
                </div>
                <div className="p-4 bg-[#020617] text-white rounded-none space-y-2">
                    <div className="flex justify-between text-[9px] font-black uppercase opacity-60"><span>Estimated Cost</span><span>{formatCurrency(telemetry?.aiCostToday || 0)}</span></div>
                    <div className="flex justify-between text-[11px] font-black uppercase text-primary"><span>Predicted Yield</span><span>{formatCurrency((telemetry?.acuConsumedToday || 0) * 0.01)}</span></div>
                </div>
            </Card>

            <Card className="rounded-none border-primary/10 bg-white p-8 space-y-4 shadow-xl">
                <div className="flex items-center gap-3">
                    <ShieldCheck className="text-primary" />
                    <h4 className="text-[10px] font-black uppercase tracking-[0.3em]">Compliance Advisory</h4>
                </div>
                <p className="text-[10px] font-bold leading-loose uppercase tracking-tight text-muted-foreground italic">
                    "Institutional risk overhead is scaling in Line with project discovery velocity. Recommend mandatory agentic audit on all nodes exceeding 100k capital commit."
                </p>
            </Card>
        </div>
      </div>
    </div>
  );
}
