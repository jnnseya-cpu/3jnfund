
'use client';

import { useState, useEffect } from 'react';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Check, X, Loader2, Eye, ShieldCheck, Zap, Bot } from 'lucide-react';
import Image from 'next/image';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { useToast } from '@/hooks/use-toast';
import type { Project, KycApplication } from '@/lib/types';
import type { GenerateReadinessScoreOutput } from '@/ai/flows/generate-readiness-score';
import { cn, formatCurrency } from '@/lib/utils';
import { adminGetPendingKyc, adminReviewKyc, adminGetSubmittedProjects, adminDecideProject } from '@/lib/api-frontend-services';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Separator } from '@/components/ui/separator';
import { runAiFeature } from '@/lib/api-frontend-services';

type CampaignWithAISuggestion = Project & {
    aiSuggestion?: GenerateReadinessScoreOutput;
};

export default function ApprovalsPage() {
  const [campaignsForApproval, setCampaignsForApproval] = useState<CampaignWithAISuggestion[]>([]);
  const [kycApps, setKycApps] = useState<KycApplication[]>([]);
  const [loadingCampaigns, setLoadingCampaigns] = useState(true);
  const [loadingKyc, setLoadingKyc] = useState(true);
  const [adminNotes, setAdminNotes] = useState<Record<string, string>>({});
  const { toast } = useToast();

  async function fetchSubmittedProjects() {
    setLoadingCampaigns(true);
    try {
      const { projects } = await adminGetSubmittedProjects();
      const projectsWithSuggestions = await Promise.all(
        (projects || []).map(async (project) => {
          try {
            const suggestion = await runAiFeature<GenerateReadinessScoreOutput>('READINESS_REVIEW', {
              sector: project.category,
              location: project.location,
              stage: project.investmentStage,
              fundingType: project.type as any,
              targetAmount: project.fundingTarget,
              description: project.fullDescription,
            });
            return { ...project, aiSuggestion: suggestion };
          } catch (e) {
            return { ...project, aiSuggestion: { competitivenessScore: 0, successScore: 0, summary: 'AI agent node offline.', improvementPlan: [] } };
          }
        })
      );
      setCampaignsForApproval(projectsWithSuggestions);
    } catch (error) {
        console.error("OS_PROJECT_QUEUE_FAULT:", error);
    } finally {
        setLoadingCampaigns(false);
    }
  }

  async function fetchKyc() {
    setLoadingKyc(true);
    try {
        const { applications } = await adminGetPendingKyc();
        setKycApps(applications || []);
    } catch(err) {
        console.error("OS_KYC_QUEUE_FAULT:", err);
    } finally {
        setLoadingKyc(false);
    }
  }

  useEffect(() => {
    fetchSubmittedProjects();
    fetchKyc();
  }, []);

  const handleCampaignApproval = async (projectId: string, action: 'LIVE' | 'REJECTED') => {
    try {
      await adminDecideProject(projectId, action, adminNotes[projectId]);
      toast({ title: `Operational Node initialized: ${action}` });
      fetchSubmittedProjects();
    } catch (error) {
      toast({ title: 'Decision Node Fault', variant: 'destructive' });
    }
  };

  const handleKycReview = async (applicationId: string, status: "APPROVED" | "REJECTED") => {
    try {
      await adminReviewKyc(applicationId, status, adminNotes[applicationId]);
      toast({ title: `Identity Node Verified: ${status}` });
      fetchKyc();
    } catch (error) {
       toast({ title: 'Compliance Fault', variant: 'destructive' });
    }
  };

  return (
    <div className="space-y-10">
      <CardHeader className="p-0">
        <div className="flex items-center gap-3 mb-2">
            <ShieldCheck className="text-primary h-5 w-5" />
            <span className="text-[10px] font-black uppercase tracking-[0.3em] text-primary">Compliance Protocol Active</span>
        </div>
        <CardTitle className="text-4xl font-black uppercase tracking-tighter">Sovereign Audit Hub</CardTitle>
      </CardHeader>

      <Card className="rounded-none border-primary/10 shadow-2xl">
        <CardContent className="p-0">
            <Tabs defaultValue="campaigns">
            <TabsList className="bg-secondary/50 h-14 p-1 rounded-none border-b border-primary/10 w-full justify-start gap-8 px-6">
                <TabsTrigger value="campaigns" className="rounded-none data-[state=active]:bg-primary data-[state=active]:text-white font-black text-[10px] uppercase tracking-widest h-full px-8">Asset Pipelines</TabsTrigger>
                <TabsTrigger value="kyc" className="rounded-none data-[state=active]:bg-primary data-[state=active]:text-white font-black text-[10px] uppercase tracking-widest h-full px-8">Identity Nodes</TabsTrigger>
            </TabsList>
            
            <TabsContent value="campaigns" className="p-6">
                <Table>
                <TableHeader className="bg-muted/30"><TableRow>
                    <TableHead className="text-[9px] font-black uppercase tracking-widest">Specification</TableHead>
                    <TableHead className="text-[9px] font-black uppercase tracking-widest">Agentic Readiness</TableHead>
                    <TableHead className="text-[9px] font-black uppercase tracking-widest text-right">Target Node</TableHead>
                    <TableHead className="text-[9px] font-black uppercase tracking-widest text-center">Auth</TableHead>
                </TableRow></TableHeader>
                <TableBody>
                    {loadingCampaigns ? (
                        <TableRow><TableCell colSpan={4} className="text-center h-48"><Loader2 className="animate-spin mx-auto text-primary" /></TableCell></TableRow>
                    ) : campaignsForApproval.length > 0 ? campaignsForApproval.map((p) => (
                    <TableRow key={p.id} className="hover:bg-primary/5 transition-colors">
                        <TableCell>
                            <div className="font-black text-xs uppercase tracking-tight">{p.title}</div>
                            <div className="text-[9px] font-bold text-muted-foreground uppercase tracking-widest">Sector: {p.category}</div>
                        </TableCell>
                        <TableCell>
                            {p.aiSuggestion && (
                                <TooltipProvider><Tooltip>
                                    <TooltipTrigger asChild>
                                        <div className="flex gap-4 cursor-help">
                                            <div className="flex flex-col items-center"><Badge className="bg-primary rounded-none h-6 px-2 text-[9px]">{p.aiSuggestion.successScore.toFixed(0)}</Badge><span className="text-[8px] font-black uppercase mt-1 opacity-40">Success</span></div>
                                            <div className="flex flex-col items-center"><Badge className="bg-accent text-white rounded-none h-6 px-2 text-[9px]">{p.aiSuggestion.competitivenessScore.toFixed(0)}</Badge><span className="text-[8px] font-black uppercase mt-1 opacity-40">Comp.</span></div>
                                        </div>
                                    </TooltipTrigger>
                                    <TooltipContent className="rounded-none border-none bg-slate-950 text-white p-4 max-w-xs text-[10px] uppercase font-bold leading-relaxed">{p.aiSuggestion.summary}</TooltipContent>
                                </Tooltip></TooltipProvider>
                            )}
                        </TableCell>
                        <TableCell className="text-right font-black text-xs">{formatCurrency(p.fundingTarget, p.currency)}</TableCell>
                        <TableCell className="text-center">
                            <Dialog>
                                <DialogTrigger asChild><Button variant="outline" size="sm" className="rounded-none text-[9px] font-black uppercase h-8"><Eye className="mr-1.5 h-3 w-3" /> Audit</Button></DialogTrigger>
                                <DialogContent className="rounded-none max-w-2xl">
                                    <DialogHeader><DialogTitle className="uppercase font-black tracking-widest">Project Audit Run</DialogTitle></DialogHeader>
                                    <div className="space-y-6 pt-6 font-bold text-xs uppercase">
                                        <p>Summary: {p.shortSummary}</p>
                                        <p>Use of funds: {p.useOfFunds}</p>
                                        <Separator />
                                        <Label className="text-[10px] font-black uppercase">Decision Notes</Label>
                                        <Textarea placeholder="Reviewer notes..." value={adminNotes[p.id] || ""} onChange={e => setAdminNotes(prev => ({...prev, [p.id]: e.target.value}))} />
                                        <div className="flex gap-4">
                                            <Button className="flex-1 rounded-none h-12 font-black uppercase" onClick={() => handleCampaignApproval(p.id, 'LIVE')}>Authorize LIVE</Button>
                                            <Button variant="destructive" className="flex-1 rounded-none h-12 font-black uppercase" onClick={() => handleCampaignApproval(p.id, 'REJECTED')}>Flag REJECTED</Button>
                                        </div>
                                    </div>
                                </DialogContent>
                            </Dialog>
                        </TableCell>
                    </TableRow>
                    )) : (<TableRow><TableCell colSpan={4} className="h-48 text-center text-[10px] font-bold uppercase opacity-30">No asset pipelines pending audit.</TableCell></TableRow>)}
                </TableBody>
                </Table>
            </TabsContent>
            
            <TabsContent value="kyc" className="p-6">
                <Table>
                <TableHeader className="bg-muted/30"><TableRow>
                    <TableHead className="text-[9px] font-black uppercase tracking-widest pl-8">Stakeholder Node</TableHead>
                    <TableHead className="text-[9px] font-black uppercase tracking-widest">Role Alignment</TableHead>
                    <TableHead className="text-[9px] font-black uppercase tracking-widest text-center pr-8">Audit Actions</TableHead>
                </TableRow></TableHeader>
                <TableBody>
                    {loadingKyc ? (
                        <TableRow><TableCell colSpan={3} className="text-center h-48"><Loader2 className="animate-spin mx-auto text-primary" /></TableCell></TableRow>
                    ) : kycApps.length > 0 ? kycApps.map((app) => (
                        <TableRow key={app.kycId} className="hover:bg-primary/5 transition-colors">
                            <TableCell className="pl-8"><div className="font-black text-xs uppercase tracking-tight">{app.firstName} {app.lastName}</div><div className="text-[9px] font-bold text-muted-foreground uppercase tracking-widest">ID: {app.userId.slice(0,12)}</div></TableCell>
                            <TableCell><Badge variant="outline" className="rounded-none border-primary/20 text-[9px] font-black uppercase tracking-widest">{app.userRole}</Badge></TableCell>
                            <TableCell className="text-center pr-8">
                                <Dialog>
                                    <DialogTrigger asChild><Button variant="outline" size="sm" className="rounded-none text-[9px] font-black uppercase h-8"><Eye className="mr-1.5 h-3 w-3" /> Evidence</Button></DialogTrigger>
                                    <DialogContent className="rounded-none max-w-xl">
                                        <DialogHeader><DialogTitle className="uppercase font-black tracking-widest">Identity Evidence node</DialogTitle></DialogHeader>
                                        <div className="space-y-6 pt-6">
                                            <div className="grid grid-cols-2 gap-4">
                                                <div className="relative aspect-video bg-muted border overflow-hidden"><Image src={app.documentFrontUrl} alt="ID Front" fill className="object-cover" /></div>
                                                <div className="relative aspect-square bg-muted border overflow-hidden"><Image src={app.selfieUrl} alt="Selfie" fill className="object-cover" /></div>
                                            </div>
                                            <Textarea placeholder="Audit notes..." value={adminNotes[app.kycId] || ""} onChange={e => setAdminNotes(prev => ({...prev, [app.kycId]: e.target.value}))} />
                                            <div className="flex gap-4">
                                                <Button className="flex-1 rounded-none h-12 font-black" onClick={() => handleKycReview(app.kycId, 'APPROVED')}>Authorize Identity</Button>
                                                <Button variant="destructive" className="flex-1 rounded-none h-12 font-black" onClick={() => handleKycReview(app.kycId, 'REJECTED')}>Flag Node</Button>
                                            </div>
                                        </div>
                                    </DialogContent>
                                </Dialog>
                            </TableCell>
                        </TableRow>
                    )) : (<TableRow><TableCell colSpan={3} className="h-48 text-center text-[10px] font-bold uppercase opacity-30">All identity nodes synchronized.</TableCell></TableRow>)}
                </TableBody>
                </Table>
            </TabsContent>
            </Tabs>
        </CardContent>
      </Card>
    </div>
  );
}
