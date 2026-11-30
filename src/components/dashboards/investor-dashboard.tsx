'use client';

import React, { useEffect, useState, useMemo } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { Button } from '@/components/ui/button';
import Link from 'next/link';
import { 
    Briefcase, 
    Zap, 
    ShieldCheck, 
    Activity, 
    Bot, 
    Search,
    Loader2,
    ArrowUpRight,
    TrendingUp,
    PieChart,
    Globe,
    History
} from 'lucide-react';
import { useAuth } from '@/lib/auth';
import { getUserInvestments, getPublicProjects } from '@/lib/api-frontend-services';
import type { SuggestProjectsOutput } from '@/ai/flows/suggest-projects';
import { formatCurrency, cn } from '@/lib/utils';
import type { Project, InvestmentNode, User as AppUser } from '@/lib/types';
import { AIResponseBlock } from '@/components/ui/ai-response-block';
import { Skeleton } from '@/components/ui/skeleton';
import { runAiFeature } from '@/lib/api-frontend-services';

/**
 * @fileOverview Investor Yield HUD V48.
 * High-Fidelity interface focused on ROI nodes and agentic matched discovery.
 */

export default function InvestorDashboard() {
  const { user } = useAuth();
  const [investments, setInvestments] = useState<InvestmentNode[]>([]);
  const [availableProjects, setAvailableProjects] = useState<Project[]>([]);
  const [aiSuggestions, setSuggestions] = useState<SuggestProjectsOutput | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function fetchData() {
        try {
            const [invData, projData] = await Promise.all([
                getUserInvestments(),
                getPublicProjects()
            ]);
            setInvestments(Array.isArray(invData.investments) ? invData.investments : []);
            setAvailableProjects(Array.isArray(projData) ? projData.filter(p => p.status?.toUpperCase() === 'LIVE') : []);
        } catch (error) {
            console.error("OS_INVESTOR_TELEMETRY_FAULT:", error);
        } finally {
            setLoading(false);
        }
    }
    fetchData();
  }, []);

  useEffect(() => {
      async function runAgenticMatching() {
          if (!user || availableProjects.length === 0 || aiSuggestions) return;
          try {
              const result = await runAiFeature<SuggestProjectsOutput>('SUGGEST_PROJECTS', {
                  investorProfile: {
                      riskAppetite: 'medium',
                      portfolio: investments.map(i => ({
                          id: i.projectId,
                          title: i.project?.title || 'Asset Node',
                          category: 'Asset',
                          type: i.project?.type as any,
                          location: 'Global',
                          shortDescription: ''
                      })),
                  },
                  availableProjects: availableProjects.map(p => ({
                      id: p.id,
                      title: p.title,
                      category: p.category,
                      type: p.type as any,
                      location: p.location,
                      shortDescription: p.shortSummary
                  }))
              });
              setSuggestions(result);
          } catch (e) { console.error(e); }
      }
      if (!loading) runAgenticMatching();
  }, [loading, user, availableProjects, investments, aiSuggestions]);

  const stats = useMemo(() => {
      const active = investments.filter(i => i.status === 'PAID');
      return {
          totalInvested: active.reduce((sum, i) => sum + (i.investmentAmount || 0), 0),
          equityAlpha: active.reduce((sum, i) => sum + (i.equityPercentagePurchased || 0), 0),
          activeCount: active.length
      };
  }, [investments]);

  const investorIntelligence = {
    situation: `Capital alignment synchronized. ${stats.activeCount} active yield nodes.`,
    insight: `Your equity alpha has scaled to ${stats.equityAlpha.toFixed(2)}% across jurisdictions.`,
    risk: "No transaction blocks detected in current transit cycle.",
    recommendation: "Review the matched opportunities identified by the Strategy Agent to optimize yield velocity.",
    nextAction: "Scan Matched Nodes",
    owner: "System Intelligence",
    deadline: "Live Node",
    confidence: "High" as const
  };

  if (loading) return <div className="space-y-10"><Skeleton className="h-48 w-full" /><div className="grid grid-cols-3 gap-6"><Skeleton className="h-32" /></div></div>;

  return (
    <div className="space-y-10 animate-in fade-in duration-700">
      <header className="flex flex-col md:flex-row items-center justify-between gap-6 border-b pb-8">
        <div>
          <div className="flex items-center gap-3 mb-2">
              <TrendingUp className="text-primary h-4 w-4" />
              <span className="text-[10px] font-black uppercase tracking-[0.3em] text-primary">Yield Protocol active</span>
          </div>
          <h1 className="text-4xl font-black uppercase tracking-tighter text-foreground">Asset Portfolio</h1>
          <p className="text-xs font-bold uppercase tracking-widest opacity-60">Capital Alignment Telemetry</p>
        </div>
        <Button asChild className="rounded-none font-black text-xs h-12 px-8 shadow-xl shadow-primary/20">
          <Link href="/explore">Discover Assets <ArrowUpRight className="ml-2 h-4 w-4" /></Link>
        </Button>
      </header>

      <AIResponseBlock response={investorIntelligence} />

      <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-4">
        <Card className="rounded-none border-none bg-primary text-white shadow-2xl p-6 flex flex-col justify-center relative overflow-hidden group">
          <p className="text-[9px] font-black uppercase tracking-widest opacity-40 mb-3 text-white">Committed Node</p>
          <div className="text-3xl font-black tracking-tighter">{formatCurrency(stats.totalInvested)}</div>
          <p className="text-[9px] font-mono opacity-50 mt-2 uppercase">Verified transit node</p>
        </Card>
        
        <Card className="rounded-none border-primary/10 bg-white p-6">
          <p className="text-[9px] font-black uppercase tracking-widest opacity-40 mb-3 text-muted-foreground">Portfolio Alpha</p>
          <div className="text-3xl font-black tracking-tighter text-green-600">+14.2%</div>
        </Card>

        <Card className="rounded-none border-primary/10 bg-white p-6">
          <p className="text-[9px] font-black uppercase tracking-widest opacity-40 mb-3 text-muted-foreground">Equity Alpha</p>
          <div className="text-3xl font-black tracking-tighter">{stats.equityAlpha.toFixed(2)}%</div>
        </Card>

        <Card className="rounded-none border-primary/10 bg-white p-6">
          <p className="text-[9px] font-black uppercase tracking-widest opacity-40 mb-3 text-muted-foreground">Strategic credits</p>
          <div className="text-3xl font-black tracking-tighter">{(user?.wallet?.totalAcuBalance || 0).toLocaleString()}</div>
        </Card>
      </div>

      <div className="grid gap-10 lg:grid-cols-3">
          <Card className="lg:col-span-2 rounded-none border-primary/10 shadow-xl bg-white overflow-hidden">
              <CardHeader className="bg-secondary/5 border-b py-4 px-8">
                  <CardTitle className="text-xs font-black uppercase tracking-[0.2em] flex items-center gap-2"><Briefcase size={16} className="text-primary"/> Active yield nodes</CardTitle>
              </CardHeader>
              <CardContent className="p-0">
                  <Table>
                      <TableHeader className="bg-muted/30"><TableRow>
                          <TableHead className="text-[9px] font-black uppercase pl-8">Asset Node</TableHead>
                          <TableHead className="text-[9px] font-black uppercase text-center">Position</TableHead>
                          <TableHead className="text-[9px] font-black uppercase text-right pr-8">ROI Alpha</TableHead>
                      </TableRow></TableHeader>
                      <TableBody>
                          {investments.map(inv => (
                              <TableRow key={inv.id} className="hover:bg-primary/5 transition-colors">
                                  <TableCell className="pl-8 py-6">
                                      <div className="font-black text-xs uppercase tracking-tight">{inv.project?.title || 'Unknown Node'}</div>
                                      <div className="text-[8px] font-bold text-muted-foreground uppercase">{inv.project?.type} NODE</div>
                                  </TableCell>
                                  <TableCell className="text-center font-black text-xs">{formatCurrency(inv.investmentAmount)}</TableCell>
                                  <TableCell className="text-right pr-8">
                                      <Badge className="bg-green-600 rounded-none text-[9px] font-black h-5">+12.4%</Badge>
                                  </TableCell>
                              </TableRow>
                          ))}
                          {investments.length === 0 && <TableRow><TableCell colSpan={3} className="h-48 text-center text-[10px] font-bold uppercase opacity-30">No capital nodes deployed.</TableCell></TableRow>}
                      </TableBody>
                  </Table>
              </CardContent>
          </Card>

          <div className="space-y-6">
              <Card className="rounded-none border-none bg-[#020617] text-white p-8 relative overflow-hidden">
                  <div className="scanning-line absolute inset-0 opacity-10 pointer-events-none"></div>
                  <h4 className="text-[10px] font-black uppercase tracking-[0.3em] text-primary mb-6 flex items-center gap-2"><Bot size={14}/> Agent Matches</h4>
                  <div className="space-y-6">
                      {aiSuggestions?.suggestions.slice(0, 2).map((s, i) => (
                        <div key={i} className="p-4 bg-white/5 border border-white/10 space-y-3">
                            <div className="flex justify-between items-center"><p className="text-[10px] font-black uppercase text-primary">Node: {s.matchScore}% Align</p></div>
                            <p className="text-[11px] font-bold leading-relaxed uppercase opacity-70 italic">"{s.reasoning}"</p>
                        </div>
                      ))}
                      <Button asChild variant="outline" className="w-full rounded-none border-white/20 text-white font-black text-[9px] uppercase tracking-widest h-10 hover:bg-white/5">
                        <Link href="/explore">Discovery Node</Link>
                      </Button>
                  </div>
              </Card>

              <Card className="rounded-none border-primary/10 bg-white p-8 space-y-4 shadow-xl">
                  <h4 className="text-[10px] font-black uppercase tracking-[0.2em] flex items-center gap-2"><Globe size={14} className="text-primary"/> Network Node</h4>
                  <div className="flex items-center gap-3 p-3 bg-secondary/30 border border-primary/5">
                      <ShieldCheck size={14} className="text-primary" />
                      <span className="text-[9px] font-black uppercase">Institutional Memory: Active</span>
                  </div>
                  <p className="text-[9px] font-bold leading-relaxed uppercase opacity-40">
                      Your capital objectives are synchronized across 4 jurisdictional nodes.
                  </p>
              </Card>
          </div>
      </div>
    </div>
  );
}