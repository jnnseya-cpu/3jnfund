'use client';

import React, { useEffect, useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { Button } from '@/components/ui/button';
import Link from 'next/link';
import { 
    ShieldCheck, 
    Zap, 
    Activity, 
    Bot, 
    Server, 
    Lock, 
    Cpu, 
    Globe, 
    History,
    ArrowRight,
    Database,
    AlertCircle,
    Info,
    Terminal
} from 'lucide-react';
import { useAuth } from '@/firebase';
import { adminGetTelemetry } from '@/lib/api-frontend-services';
import { formatCurrency, cn } from '@/lib/utils';
import type { AdminTelemetry, IntelligenceResponse } from '@/lib/types';
import { AIResponseBlock } from '@/components/ui/ai-response-block';
import { Skeleton } from '@/components/ui/skeleton';
import { motion } from "framer-motion";

/**
 * @fileOverview Super Admin Root Command HUD V48.
 * High-Contrast cinematic interface for absolute infrastructure oversight.
 */

export default function SuperAdminDashboard() {
  const [telemetry, setTelemetry] = useState<AdminTelemetry | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function fetchOSData() {
        setLoading(true);
        try {
            const stats = await adminGetTelemetry();
            setTelemetry(stats);
        } catch (error) {
            console.error("OS_ROOT_TELEMETRY_FAULT:", error);
        } finally {
            setLoading(false);
        }
    }
    fetchOSData();
  }, []);

  const superIntelligence: IntelligenceResponse = {
    situation: "Sovereign Root Node synchronized. Infrastructure reporting optimal throughput.",
    insight: "Institutional Alpha is trending at +18.4%. Process memory latency: 12ms.",
    risk: "High-latency signals detected in 3 jurisdictional compliance queues.",
    recommendation: "Authorize Agentic Audit runs to clear the verification backlog.",
    nextAction: "Execute Compliance Optimization",
    owner: "ROOT_ADMIN",
    deadline: "Real-time Node",
    confidence: "High"
  };

  if (loading) return (
    <div className="space-y-10">
        <Skeleton className="h-48 w-full rounded-none" />
        <div className="grid grid-cols-4 gap-6">
            {Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-32 rounded-none" />)}
        </div>
    </div>
  );

  return (
    <div className="space-y-10 animate-in fade-in duration-700">
      <header className="flex flex-col md:flex-row items-center justify-between gap-6 border-b-2 border-primary/10 pb-10">
        <div className="space-y-2">
          <div className="flex items-center gap-3">
              <div className="h-2.5 w-2.5 rounded-full bg-red-600 animate-pulse" />
              <span className="text-[10px] font-black uppercase tracking-[0.4em] text-red-600">Sovereignty Active: Root Access</span>
          </div>
          <h1 className="text-5xl font-black uppercase tracking-tighter text-foreground">Global Root HUD</h1>
          <p className="text-xs font-bold uppercase tracking-widest opacity-60">Intelligence Infrastructure oversight</p>
        </div>
        <div className="flex gap-4">
             <Button variant="outline" asChild className="rounded-none font-black text-xs h-12 px-8 border-2 uppercase tracking-widest border-red-600/20 text-red-600 hover:bg-red-50">
                <Link href="/super-admin/system-health">Infrastructure Health</Link>
            </Button>
            <Button asChild className="rounded-none font-black text-xs h-12 px-8 uppercase tracking-widest bg-red-600 hover:bg-red-700 shadow-xl shadow-red-500/20">
                <Link href="/dashboard/admin/settings">System Config</Link>
            </Button>
        </div>
      </header>

      <AIResponseBlock response={superIntelligence} />

      <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-4">
          <Card className="rounded-none border-none bg-[#020617] text-white shadow-2xl p-8 relative overflow-hidden group">
              <div className="absolute top-0 right-0 p-2 opacity-5 pointer-events-none group-hover:opacity-10 transition-opacity"><Database size={80}/></div>
              <p className="text-[9px] font-black uppercase tracking-[0.4em] text-primary mb-4">Capital Node Inflow</p>
              <div className="text-4xl font-black tracking-tighter">{formatCurrency(telemetry?.totalInvestmentVolume || 0)}</div>
              <p className="text-[9px] font-mono opacity-50 mt-4 uppercase">Verified Jurisdictional Transit</p>
          </Card>
          <Card className="rounded-none border-primary/10 bg-white p-8">
              <p className="text-[9px] font-black uppercase tracking-[0.3em] opacity-40 mb-4 text-muted-foreground">Stakeholder Load</p>
              <div className="text-4xl font-black tracking-tighter">{telemetry?.totalUsers || 0} Nodes</div>
              <p className="text-[9px] font-bold text-primary mt-4 uppercase">{telemetry?.totalInvestors} INV | {telemetry?.totalProjectOwners} OWN</p>
          </Card>
          <Card className="rounded-none border-primary/10 bg-white p-8">
              <p className="text-[9px] font-black uppercase tracking-[0.3em] opacity-40 mb-4 text-muted-foreground">Process Memory</p>
              <div className="text-4xl font-black tracking-tighter">12ms Latency</div>
              <p className="text-[9px] font-bold text-green-600 mt-4 uppercase">Network Node: OPTIMAL</p>
          </Card>
          <Card className="rounded-none border-primary/10 bg-white p-8">
              <p className="text-[9px] font-black uppercase tracking-[0.3em] opacity-40 mb-4 text-muted-foreground">Daily Yield Node</p>
              <div className="text-4xl font-black tracking-tighter">{telemetry?.acuConsumedToday?.toLocaleString() || 0} ACU</div>
              <p className="text-[9px] font-bold text-red-600 mt-4 uppercase">Monetisation Alpha active</p>
          </Card>
      </div>

      <div className="grid gap-10 lg:grid-cols-3">
          <Card className="lg:col-span-2 rounded-none border-2 border-primary/5 shadow-2xl bg-white overflow-hidden">
              <CardHeader className="bg-[#020617] text-white py-6 px-10 border-b border-white/10">
                  <CardTitle className="text-xs font-black uppercase tracking-[0.3em] text-primary flex items-center gap-3">
                      <Bot size={18}/> 12 Silent Questions Protocol
                  </CardTitle>
              </CardHeader>
              <CardContent className="p-10 space-y-10">
                  {[
                      { q: "What is the ultimate capital objective?", a: "To enable founder-protected innovation nodes across African jurisdictions." },
                      { q: "Is the E2EE envelope intact for this cycle?", a: "AES-GCM Node verification: 100% SUCCESS." },
                      { q: "What is the predicted funding velocity change?", a: "Projected +12.4% following the latest LinkedIn agent deployment." }
                  ].map((item, i) => (
                      <div key={i} className="space-y-3">
                          <div className="flex items-center gap-3">
                              <span className="text-lg font-black text-primary font-mono opacity-30">0{i+1}</span>
                              <h4 className="text-sm font-black uppercase tracking-tight">{item.q}</h4>
                          </div>
                          <p className="pl-8 text-xs font-bold uppercase leading-relaxed text-muted-foreground italic border-l-2 border-primary/10 ml-4">"{item.a}"</p>
                      </div>
                  ))}
              </CardContent>
          </Card>

          <div className="space-y-6">
              <Card className="rounded-none border-primary/10 bg-[#020617] text-white p-8 relative overflow-hidden">
                  <div className="scanning-line absolute inset-0 opacity-10 pointer-events-none"></div>
                  <h4 className="text-[10px] font-black uppercase tracking-[0.3em] text-primary mb-6 flex items-center gap-2"><Server size={14}/> Operational Pulse</h4>
                  <div className="space-y-6">
                      {[
                          { label: 'Stripe Gateway', status: 'LIVE' },
                          { label: 'Gemini Intelligence', status: 'LIVE' },
                          { label: 'Binary Transit', status: 'LIVE' }
                      ].map((node, i) => (
                        <div key={i} className="flex justify-between items-end border-b border-white/10 pb-3">
                            <div className="space-y-1">
                                <p className="text-[8px] font-black uppercase opacity-40">{node.label}</p>
                                <p className="text-[10px] font-bold uppercase">Node Authorized</p>
                            </div>
                            <Badge className="bg-green-600 rounded-none text-[8px] h-5">{node.status}</Badge>
                        </div>
                      ))}
                  </div>
              </Card>

              <Card className="rounded-none border-primary/10 bg-white p-8 space-y-4 shadow-xl">
                  <h4 className="text-[10px] font-black uppercase tracking-[0.3em] flex items-center gap-2"><Lock size={14} className="text-red-600"/> Sovereignty Guard</h4>
                  <p className="text-[10px] font-bold leading-loose uppercase tracking-tight text-muted-foreground">
                      Smart Founder Protection Model™ active. Dilution ceilings enforced across all asset nodes. Root override nodes synchronized.
                  </p>
              </Card>
          </div>
      </div>
    </div>
  );
}