
'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import Link from 'next/link';
import { 
    Zap, 
    Landmark, 
    Bot, 
    PlusCircle, 
    Activity,
    Lightbulb,
    TrendingUp,
    Target,
    Calculator,
    FilePen,
    Lock
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { useAuth } from '@/firebase';
import { getUserCampaigns } from '@/lib/api-frontend-services';
import { AIResponseBlock } from '@/components/ui/ai-response-block';
import { formatCurrency } from '@/lib/utils';
import type { Project, IntelligenceResponse } from '@/lib/types';
import { Skeleton } from '@/components/ui/skeleton';

/**
 * @fileOverview Project Owner Command Centre V62 (FINAL).
 * Tactical HUD focused on capital ingestion and agentic strategic growth.
 * 
 * --- PROTECTED SYSTEM MODULES (NON-REMOVAL) ---
 * DO NOT REMOVE OR HIDE:
 * - AI Strategic Tools
 * - Niche Finder
 * - Readiness Assessment
 * - Suggest Terms
 * - Financial Projections
 * - Campaign Pitch Generator
 * - Submit Project
 * ----------------------------------------------
 */

export default function ProjectOwnerDashboard() {
  const { user } = useAuth();
  const [myCampaigns, setMyCampaigns] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function fetchData() {
        try {
            const data = await getUserCampaigns();
            setMyCampaigns(Array.isArray(data.campaigns) ? data.campaigns : []);
        } catch (error) {
            console.error("OS_OWNER_TELEMETRY_FAULT:", error);
        } finally {
            setLoading(false);
        }
    }
    fetchData();
  }, []);

  const stats = useMemo(() => {
      const live = myCampaigns.filter(p => p.status?.toUpperCase() === 'LIVE');
      return {
          totalRaised: myCampaigns.reduce((sum, p) => sum + (p.raisedAmount || 0), 0),
          totalTarget: myCampaigns.reduce((sum, p) => sum + (p.fundingTarget || 1), 0),
          liveCount: live.length,
          totalViews: 1248,
          conversion: 4.2
      };
  }, [myCampaigns]);

  const ownerIntelligence: IntelligenceResponse = {
    situation: `Asset command centre synchronized. ${stats.liveCount} active pipelines.`,
    insight: "Traffic velocity is trending +12.4% via professional LinkedIn nodes.",
    risk: "Identity node verification pending in 1 high-latency jurisdiction.",
    recommendation: "Deploy AI Strategic Tools to optimize technical annex nodes and improve investor readiness scores.",
    nextAction: "Execute Niche Scoping",
    owner: "Intelligence OS",
    deadline: "Live Node",
    confidence: "High"
  };

  if (loading) return <div className="space-y-10"><Skeleton className="h-40 w-full" /><div className="grid grid-cols-4 gap-6"><Skeleton className="h-32" /><Skeleton className="h-32" /><Skeleton className="h-32" /><Skeleton className="h-32" /></div></div>;

  return (
    <div className="space-y-12 animate-in fade-in duration-700">
      <header className="flex flex-col md:flex-row items-center justify-between gap-6 border-b pb-8">
        <div className="space-y-1">
          <div className="flex items-center gap-3 mb-2">
              <Zap className="text-primary h-4 w-4" />
              <span className="text-[10px] font-black uppercase tracking-[0.3em] text-primary">Core Intelligence Node: Operational</span>
          </div>
          <h1 className="text-4xl font-black uppercase tracking-tighter text-foreground">Founder command</h1>
          <p className="text-xs font-bold uppercase tracking-widest opacity-60">Sovereign Deployment HUD</p>
        </div>
        <Button asChild className="rounded-none font-black text-xs h-12 px-8 shadow-xl shadow-primary/20 bg-primary hover:bg-primary/90 text-white border-none">
          <Link href="/dashboard/create-project"><PlusCircle className="mr-2 h-4 w-4" /> Initialize New Asset</Link>
        </Button>
      </header>

      <AIResponseBlock response={ownerIntelligence} />

      {/* ABSOLUTE LOCKED REQUIREMENT: AI Strategic Tools Section */}
      <section id="AI_STRATEGIC_TOOLS" className="space-y-6">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-black uppercase tracking-[0.4em] text-primary flex items-center gap-3">
                <Bot className="h-5 w-5" /> AI Strategic Tools
            </h2>
            <Badge variant="outline" className="rounded-none border-primary/20 text-[9px] font-black uppercase tracking-widest px-3 h-6">
                <Lock className="w-2.5 h-2.5 mr-1.5 opacity-50" /> Permanent Infrastructure
            </Badge>
          </div>
          
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-5">
              {[
                  { id: 'NICHE_FINDER', href: '/dashboard/niche-finder', icon: Lightbulb, label: 'Niche Finder', desc: 'Identify Demand' },
                  { id: 'READINESS_ASSESSMENT', href: '/dashboard/readiness', icon: TrendingUp, label: 'Readiness Assess', desc: 'Score Readiness' },
                  { id: 'SUGGEST_TERMS', href: '/dashboard/suggest-terms', icon: Target, label: 'Suggest Terms', desc: 'Structure Deal' },
                  { id: 'FINANCIAL_PROJECTIONS', href: '/dashboard/financial-projections', icon: Calculator, label: 'Financial Proj.', desc: 'Predict ROI' },
                  { id: 'PITCH_GENERATION', href: '/dashboard/create-campaign', icon: FilePen, label: 'AI Pitch Gen', desc: 'Craft Narrative' }
              ].map((tool) => (
                  <Link key={tool.id} id={tool.id} href={tool.href} className="group">
                      <Card className="rounded-none border-2 border-primary/5 hover:border-primary/20 hover:bg-primary/5 transition-all p-6 space-y-4 shadow-sm h-full flex flex-col justify-center">
                          <tool.icon className="h-6 w-6 text-primary opacity-40 group-hover:opacity-100 transition-opacity mb-2" />
                          <div className="space-y-1">
                            <p className="text-[10px] font-black uppercase tracking-widest">{tool.label}</p>
                            <p className="text-[8px] font-bold text-muted-foreground uppercase opacity-0 group-hover:opacity-100 transition-opacity">{tool.desc}</p>
                          </div>
                      </Card>
                  </Link>
              ))}
          </div>
      </section>

      <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-4">
        <Card className="rounded-none border-none bg-[#020617] text-white shadow-2xl p-8 relative overflow-hidden group">
          <div className="absolute top-0 right-0 p-2 opacity-5 pointer-events-none group-hover:opacity-10 transition-opacity"><Landmark size={60}/></div>
          <p className="text-[9px] font-black uppercase tracking-widest opacity-40 mb-4 text-primary">Total Ingested</p>
          <div className="text-4xl font-black tracking-tighter leading-none">{formatCurrency(stats.totalRaised)}</div>
        </Card>
        
        <Card className="rounded-none border-primary/10 bg-white p-8 space-y-4 shadow-xl">
          <p className="text-[9px] font-black uppercase tracking-widest opacity-40 text-muted-foreground">Ingestion Progress</p>
          <div className="text-4xl font-black tracking-tighter leading-none">{Math.round((stats.totalRaised / stats.totalTarget) * 100)}%</div>
          <Progress value={(stats.totalRaised / stats.totalTarget) * 100} className="h-1 rounded-none bg-primary/10" indicatorClassName="bg-primary" />
        </Card>

        <Card className="rounded-none border-primary/10 bg-white p-8 shadow-xl">
          <p className="text-[9px] font-black uppercase tracking-widest opacity-40 mb-4 text-muted-foreground">Discovery impressions</p>
          <div className="text-4xl font-black tracking-tighter leading-none">{stats.totalViews.toLocaleString()}</div>
        </Card>

        <Card className="rounded-none border-primary/10 bg-white p-8 shadow-xl">
          <p className="text-[9px] font-black uppercase tracking-widest opacity-40 mb-4 text-muted-foreground">Conversion Alpha</p>
          <div className="text-4xl font-black tracking-tighter text-green-600 leading-none">{stats.conversion}%</div>
        </Card>
      </div>

      <Card id="SUBMIT_PROJECT" className="rounded-none border-primary/10 shadow-2xl bg-white overflow-hidden">
          <CardHeader className="bg-secondary/5 border-b py-6 px-10">
              <CardTitle className="text-xs font-black uppercase tracking-[0.3em] flex items-center gap-3">
                  <Activity size={18} className="text-primary"/> Operational pipelines
              </CardTitle>
          </CardHeader>
          <CardContent className="p-0">
              <Table>
                  <TableHeader className="bg-muted/30"><TableRow>
                      <TableHead className="text-[9px] font-black uppercase pl-10">Asset Node</TableHead>
                      <TableHead className="text-[9px] font-black uppercase text-center">Status</TableHead>
                      <TableHead className="text-[9px] font-black uppercase text-right pr-10">Capital Velocity</TableHead>
                  </TableRow></TableHeader>
                  <TableBody>
                      {myCampaigns.map(p => (
                          <TableRow key={p.id} className="hover:bg-primary/5 transition-colors">
                              <TableCell className="pl-10 py-8">
                                  <div className="font-black text-sm uppercase tracking-tight">{p.title}</div>
                                  <div className="text-[8px] font-bold text-muted-foreground uppercase">{p.type} node</div>
                              </TableCell>
                              <TableCell className="text-center">
                                  <Badge className="rounded-none text-[8px] font-black uppercase h-5 bg-slate-100 text-slate-800 border-none px-3">{p.status?.toUpperCase()}</Badge>
                              </TableCell>
                              <TableCell className="text-right pr-10">
                                  <div className="font-black text-xs">{formatCurrency(p.raisedAmount)}</div>
                                  <div className="text-[8px] font-bold opacity-40 uppercase tracking-widest mt-1">of {formatCurrency(p.fundingTarget)}</div>
                              </TableCell>
                          </TableRow>
                      ))}
                      {myCampaigns.length === 0 && <TableRow><TableCell colSpan={3} className="h-48 text-center text-[10px] font-bold uppercase opacity-30">No active asset nodes detected.</TableCell></TableRow>}
                  </TableBody>
              </Table>
          </CardContent>
      </Card>
    </div>
  );
}
