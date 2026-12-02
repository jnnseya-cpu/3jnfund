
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
import type { Project, KycApplication } from '@3jn/shared/types';
import type { GenerateReadinessScoreOutput } from '@3jn/shared/ai-contracts';
import { cn, formatCurrency } from '@/lib/utils';
import { adminGetPendingKyc, adminReviewKyc, adminGetSubmittedProjects, adminDecideProject } from '@/lib/api-frontend-services';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Separator } from '@/components/ui/separator';
import { runAiFeature } from '@/lib/api-frontend-services';
import { useT } from '@/lib/i18n';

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
  const t = useT();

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
            return { ...project, aiSuggestion: { competitivenessScore: 0, successScore: 0, summary: t('AI agent offline.'), improvementPlan: [] } };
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
      toast({ title: t('Decision recorded: {decision}', { decision: action === 'LIVE' ? t('live') : t('rejected') }) });
      fetchSubmittedProjects();
    } catch (error) {
      toast({ title: t('Decision Fault'), variant: 'destructive' });
    }
  };

  const handleKycReview = async (applicationId: string, status: "APPROVED" | "REJECTED") => {
    try {
      await adminReviewKyc(applicationId, status, adminNotes[applicationId]);
      toast({ title: t('Identity decision recorded: {decision}', { decision: status === 'APPROVED' ? t('approved') : t('rejected') }) });
      fetchKyc();
    } catch (error) {
       toast({ title: t('Compliance Fault'), variant: 'destructive' });
    }
  };

  return (
    <div className="space-y-10">
      <CardHeader className="p-0">
        <div className="flex items-center gap-3 mb-2">
            <ShieldCheck className="text-primary h-5 w-5" />
            <span className="text-xs font-bold text-primary">{t('Human review queue')}</span>
        </div>
        <CardTitle className="text-4xl font-bold">{t('Reviews')}</CardTitle>
      </CardHeader>

      <Card className="border-primary/10 shadow-2xl">
        <CardContent className="p-0">
            <Tabs defaultValue="campaigns">
            <TabsList className="bg-secondary/50 h-14 p-1 border-b border-primary/10 w-full justify-start gap-8 px-6">
                <TabsTrigger value="campaigns" className="data-[state=active]:bg-primary data-[state=active]:text-primary-foreground font-bold text-xs h-full px-8">{t('Projects')}</TabsTrigger>
                <TabsTrigger value="kyc" className="data-[state=active]:bg-primary data-[state=active]:text-primary-foreground font-bold text-xs h-full px-8">{t('Identity')}</TabsTrigger>
            </TabsList>
            
            <TabsContent value="campaigns" className="p-6">
                <Table>
                <TableHeader className="bg-muted/30"><TableRow>
                    <TableHead className="text-xs font-bold">{t('Project')}</TableHead>
                    <TableHead className="text-xs font-bold">{t('AI readiness')}</TableHead>
                    <TableHead className="text-xs font-bold text-right">{t('Target')}</TableHead>
                    <TableHead className="text-xs font-bold text-center">{t('Decision')}</TableHead>
                </TableRow></TableHeader>
                <TableBody>
                    {loadingCampaigns ? (
                        <TableRow><TableCell colSpan={4} className="text-center h-48"><Loader2 className="animate-spin mx-auto text-primary" /></TableCell></TableRow>
                    ) : campaignsForApproval.length > 0 ? campaignsForApproval.map((p) => (
                    <TableRow key={p.id} className="hover:bg-primary/5 transition-colors">
                        <TableCell>
                            <div className="font-bold text-xs">{p.title}</div>
                            <div className="text-xs font-bold text-muted-foreground">{t('Sector:')} {p.category}</div>
                        </TableCell>
                        <TableCell>
                            {p.aiSuggestion && (
                                <TooltipProvider><Tooltip>
                                    <TooltipTrigger asChild>
                                        <div className="flex gap-4 cursor-help">
                                            <div className="flex flex-col items-center"><Badge className="bg-primary h-6 px-2 text-xs">{p.aiSuggestion.successScore.toFixed(0)}</Badge><span className="text-xs font-bold mt-1 opacity-40">{t('Success')}</span></div>
                                            <div className="flex flex-col items-center"><Badge className="bg-accent text-white h-6 px-2 text-xs">{p.aiSuggestion.competitivenessScore.toFixed(0)}</Badge><span className="text-xs font-bold mt-1 opacity-40">{t('Comp.')}</span></div>
                                        </div>
                                    </TooltipTrigger>
                                    <TooltipContent className="border-none bg-slate-950 text-white p-4 max-w-xs text-xs font-bold leading-relaxed">{p.aiSuggestion.summary}</TooltipContent>
                                </Tooltip></TooltipProvider>
                            )}
                        </TableCell>
                        <TableCell className="text-right font-bold text-xs">{formatCurrency(p.fundingTarget, p.currency)}</TableCell>
                        <TableCell className="text-center">
                            <Dialog>
                                <DialogTrigger asChild><Button variant="outline" size="sm" className="text-xs font-bold h-8"><Eye className="mr-1.5 h-3 w-3" /> {t('Audit')}</Button></DialogTrigger>
                                <DialogContent className="max-w-2xl">
                                    <DialogHeader><DialogTitle className="font-bold">{t('Project Audit Run')}</DialogTitle></DialogHeader>
                                    <div className="space-y-6 pt-6 font-bold text-xs">
                                        <p>{t('Summary:')} {p.shortSummary}</p>
                                        <p>{t('Use of funds:')} {p.useOfFunds}</p>
                                        <Separator />
                                        <Label className="text-xs font-bold">{t('Decision Notes')}</Label>
                                        <Textarea placeholder={t('Reviewer notes...')} value={adminNotes[p.id] || ""} onChange={e => setAdminNotes(prev => ({...prev, [p.id]: e.target.value}))} />
                                        <div className="flex gap-4">
                                            <Button className="flex-1 h-12 font-bold" onClick={() => handleCampaignApproval(p.id, 'LIVE')}>{t('Authorize LIVE')}</Button>
                                            <Button variant="destructive" className="flex-1 h-12 font-bold" onClick={() => handleCampaignApproval(p.id, 'REJECTED')}>{t('Flag REJECTED')}</Button>
                                        </div>
                                    </div>
                                </DialogContent>
                            </Dialog>
                        </TableCell>
                    </TableRow>
                    )) : (<TableRow><TableCell colSpan={4} className="h-48 text-center text-xs font-bold opacity-30">{t('No projects waiting for a human decision. The AI reviewers have handled everything.')}</TableCell></TableRow>)}
                </TableBody>
                </Table>
            </TabsContent>
            
            <TabsContent value="kyc" className="p-6">
                <Table>
                <TableHeader className="bg-muted/30"><TableRow>
                    <TableHead className="text-xs font-bold pl-8">{t('Stakeholder')}</TableHead>
                    <TableHead className="text-xs font-bold">{t('Role Alignment')}</TableHead>
                    <TableHead className="text-xs font-bold text-center pr-8">{t('Audit Actions')}</TableHead>
                </TableRow></TableHeader>
                <TableBody>
                    {loadingKyc ? (
                        <TableRow><TableCell colSpan={3} className="text-center h-48"><Loader2 className="animate-spin mx-auto text-primary" /></TableCell></TableRow>
                    ) : kycApps.length > 0 ? kycApps.map((app) => (
                        <TableRow key={app.kycId} className="hover:bg-primary/5 transition-colors">
                            <TableCell className="pl-8"><div className="font-bold text-xs">{app.firstName} {app.lastName}</div><div className="text-xs font-bold text-muted-foreground">{t('ID:')} {app.userId.slice(0,12)}</div></TableCell>
                            <TableCell><Badge variant="outline" className="border-primary/20 text-xs font-bold">{app.userRole}</Badge></TableCell>
                            <TableCell className="text-center pr-8">
                                <Dialog>
                                    <DialogTrigger asChild><Button variant="outline" size="sm" className="text-xs font-bold h-8"><Eye className="mr-1.5 h-3 w-3" /> {t('Evidence')}</Button></DialogTrigger>
                                    <DialogContent className="max-w-xl">
                                        <DialogHeader><DialogTitle className="font-bold">{t('Identity Evidence')}</DialogTitle></DialogHeader>
                                        <div className="space-y-6 pt-6">
                                            <div className="grid grid-cols-2 gap-4">
                                                <div className="relative aspect-video bg-muted border overflow-hidden"><Image src={app.documentFrontUrl} alt={t('ID Front')} fill className="object-cover" /></div>
                                                <div className="relative aspect-square bg-muted border overflow-hidden"><Image src={app.selfieUrl} alt={t('Selfie')} fill className="object-cover" /></div>
                                            </div>
                                            {app.bankLinks && app.bankLinks.length > 0 && (
                                                <div className="rounded-lg border p-3 text-sm">
                                                    <p className="font-bold">{t('Linked bank (Plaid)')}</p>
                                                    {app.bankLinks.map((b) => (
                                                        <p key={b.id} className="mt-1">
                                                            {b.institutionName ?? t('Bank')} ···{b.accountMask ?? '----'}:{' '}
                                                            <span className={b.ownership === 'VERIFIED' ? 'text-green-500' : b.ownership === 'MISMATCH' ? 'text-red-500' : 'text-muted-foreground'}>
                                                                {b.ownership === 'VERIFIED' ? t('account holder name matches') : b.ownership === 'MISMATCH' ? t('account holder name does NOT match') : t('bank did not share the holder name')}
                                                            </span>
                                                        </p>
                                                    ))}
                                                </div>
                                            )}
                                            <Textarea placeholder={t('Audit notes...')} value={adminNotes[app.kycId] || ""} onChange={e => setAdminNotes(prev => ({...prev, [app.kycId]: e.target.value}))} />
                                            <div className="flex gap-4">
                                                <Button className="flex-1 h-12 font-bold" onClick={() => handleKycReview(app.kycId, 'APPROVED')}>{t('Authorize Identity')}</Button>
                                                <Button variant="destructive" className="flex-1 h-12 font-bold" onClick={() => handleKycReview(app.kycId, 'REJECTED')}>{t('Flag')}</Button>
                                            </div>
                                        </div>
                                    </DialogContent>
                                </Dialog>
                            </TableCell>
                        </TableRow>
                    )) : (<TableRow><TableCell colSpan={3} className="h-48 text-center text-xs font-bold opacity-30">{t('All identity synchronized.')}</TableCell></TableRow>)}
                </TableBody>
                </Table>
            </TabsContent>
            </Tabs>
        </CardContent>
      </Card>
    </div>
  );
}
