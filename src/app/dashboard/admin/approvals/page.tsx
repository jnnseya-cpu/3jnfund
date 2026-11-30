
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
import { Check, X, Loader2 } from 'lucide-react';
import Link from 'next/link';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { useToast } from '@/hooks/use-toast';
import type { Project, User as AppUser } from '@/lib/types';
import { generateReadinessScore, GenerateReadinessScoreOutput } from '@/ai/flows/generate-readiness-score';
import { cn } from '@/lib/utils';
import { apiRequest } from '@/lib/api-client';

type CampaignWithAISuggestion = Project & {
    aiSuggestion?: GenerateReadinessScoreOutput;
};

const getScoreColorClass = (score: number) => {
    if (score >= 8) return 'bg-green-500 text-white';
    if (score >= 5) return 'bg-amber-500 text-white';
    return 'bg-red-500 text-white';
};


export default function ApprovalsPage() {
  const [campaignsForApproval, setCampaignsForApproval] = useState<CampaignWithAISuggestion[]>([]);
  const [usersForKyc, setUsersForKyc] = useState<AppUser[]>([]);
  const [loadingCampaigns, setLoadingCampaigns] = useState(true);
  const [loadingKyc, setLoadingKyc] = useState(true);
  const { toast } = useToast();

  async function fetchSubmittedProjects() {
    setLoadingCampaigns(true);
    try {
      const { projects } = await apiRequest<{ projects: Project[] }>('/admin/projects/submitted');
      
      const projectsWithSuggestions = await Promise.all(
        projects.map(async (project) => {
          try {
            const suggestion = await generateReadinessScore({
              sector: project.category,
              location: project.location,
              stage: project.investmentStage,
              fundingType: project.type,
              targetAmount: project.targetAmount,
              description: project.longDescription,
            });
            return { ...project, aiSuggestion: suggestion };
          } catch (e) {
            console.error(`AI analysis failed for project ${project.id}:`, e);
            return { ...project, aiSuggestion: {
              competitivenessScore: 0,
              successScore: 0,
              summary: 'AI analysis failed to run.',
              improvementPlan: []
            } };
          }
        })
      );
      setCampaignsForApproval(projectsWithSuggestions);
    } catch (error) {
        toast({ title: 'Error', description: 'Could not fetch projects for approval.', variant: 'destructive'});
    } finally {
        setLoadingCampaigns(false);
    }
  }

  async function fetchPendingKyc() {
    setLoadingKyc(true);
    try {
        const { users } = await apiRequest<{ users: AppUser[] }>('/admin/kyc/pending');
        setUsersForKyc(users);
    } catch(err) {
        toast({ title: 'Error', description: 'Could not fetch users for KYC review.', variant: 'destructive'});
    } finally {
        setLoadingKyc(false);
    }
  }

  useEffect(() => {
    fetchSubmittedProjects();
    fetchPendingKyc();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleCampaignApproval = async (projectId: string, action: 'live' | 'rejected') => {
    const originalCampaigns = [...campaignsForApproval];
    setCampaignsForApproval(prev => prev.filter(p => p.id !== projectId));
    
    toast({
        title: `Campaign ${action === 'live' ? 'Approved' : 'Rejected'}`,
        description: `The campaign status has been updated.`,
    });

    try {
      await apiRequest(`/admin/projects/${projectId}/decision`, {
        method: 'POST',
        body: { decision: action }
      });
    } catch (error) {
      toast({ title: 'Update Failed', description: 'Could not update the project status.', variant: 'destructive' });
      setCampaignsForApproval(originalCampaigns);
    }
  };

  const handleKycAction = async (userId: string, action: 'passed' | 'failed') => {
    const originalUsers = [...usersForKyc];
    setUsersForKyc(prev => prev.filter(u => u.id !== userId));
     toast({
        title: `User KYC ${action === 'passed' ? 'Verified' : 'Flagged'}`,
        description: `The user has been ${action} and removed from the queue.`,
    });
    try {
      await apiRequest(`/admin/kyc/users/${userId}/kyc`, {
        method: 'PATCH',
        body: { status: action }
      });
    } catch (error) {
       toast({ title: 'Update Failed', description: 'Could not update user KYC status.', variant: 'destructive' });
       setUsersForKyc(originalUsers);
    }
  };


  return (
    <Card>
      <CardHeader>
        <CardTitle>Approval Queue</CardTitle>
        <CardDescription>
          Review and approve new campaigns and user KYC/AML submissions. AI suggestions are provided as a guide.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <Tabs defaultValue="campaigns">
          <TabsList>
            <TabsTrigger value="campaigns">Campaigns</TabsTrigger>
            <TabsTrigger value="kyc">User KYC</TabsTrigger>
          </TabsList>
          <TabsContent value="campaigns">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Campaign</TableHead>
                  <TableHead>Owner</TableHead>
                  <TableHead>AI Readiness Score</TableHead>
                  <TableHead className="text-right">Target</TableHead>
                  <TableHead className="text-center">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loadingCampaigns ? (
                    <TableRow>
                        <TableCell colSpan={5} className="text-center h-24">
                            <Loader2 className="animate-spin mx-auto text-primary" />
                        </TableCell>
                    </TableRow>
                ) : campaignsForApproval.length > 0 ? campaignsForApproval.map((project) => (
                  <TableRow key={project.id}>
                    <TableCell>
                      <Link href={`/projects/${project.slug}`} className="font-medium hover:underline">
                        {project.title}
                      </Link>
                      <div className="text-sm text-muted-foreground">{project.type} / {project.category}</div>
                    </TableCell>
                    <TableCell>{project.owner.name}</TableCell>
                    <TableCell>
                        {project.aiSuggestion ? (
                            <TooltipProvider>
                                <Tooltip>
                                    <TooltipTrigger asChild>
                                        <div className="flex items-center gap-2 cursor-help">
                                            <div className="flex flex-col items-center">
                                                <Badge className={cn("w-12 justify-center", getScoreColorClass(project.aiSuggestion.competitivenessScore))}>{project.aiSuggestion.competitivenessScore.toFixed(1)}</Badge>
                                                <span className="text-xs text-muted-foreground mt-1">Comp.</span>
                                            </div>
                                             <div className="flex flex-col items-center">
                                                <Badge className={cn("w-12 justify-center", getScoreColorClass(project.aiSuggestion.successScore))}>{project.aiSuggestion.successScore.toFixed(1)}</Badge>
                                                <span className="text-xs text-muted-foreground mt-1">Success</span>
                                            </div>
                                        </div>
                                    </TooltipTrigger>
                                    <TooltipContent align="start">
                                        <p className="max-w-xs font-semibold">AI Summary</p>
                                        <p className="max-w-xs text-muted-foreground">{project.aiSuggestion.summary}</p>
                                    </TooltipContent>
                                </Tooltip>
                            </TooltipProvider>
                        ) : (
                            <span className="text-muted-foreground text-xs">Generating...</span>
                        )}
                    </TableCell>
                    <TableCell className="text-right">
                      {new Intl.NumberFormat('en-US', { style: 'currency', currency: project.currency }).format(project.targetAmount)}
                    </TableCell>
                    <TableCell className="flex justify-center gap-2">
                        <Button variant="outline" size="sm" className="text-green-600 border-green-600 hover:bg-green-50 hover:text-green-700" onClick={() => handleCampaignApproval(project.id, 'live')}>
                            <Check className="h-4 w-4 mr-1" />
                            Approve
                        </Button>
                         <Button variant="outline" size="sm" className="text-red-600 border-red-600 hover:bg-red-50 hover:text-red-700" onClick={() => handleCampaignApproval(project.id, 'rejected')}>
                            <X className="h-4 w-4 mr-1" />
                            Reject
                        </Button>
                    </TableCell>
                  </TableRow>
                )) : (
                     <TableRow>
                        <TableCell colSpan={5} className="text-center h-24 text-muted-foreground">
                            No campaigns awaiting approval.
                        </TableCell>
                    </TableRow>
                )}
              </TableBody>
            </Table>
          </TabsContent>
          <TabsContent value="kyc">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>User</TableHead>
                  <TableHead>Email</TableHead>
                  <TableHead>Role</TableHead>
                  <TableHead className="text-center">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                 {loadingKyc ? (
                     <TableRow>
                        <TableCell colSpan={4} className="text-center h-24">
                            <Loader2 className="animate-spin mx-auto text-primary" />
                        </TableCell>
                    </TableRow>
                 ) : usersForKyc.length > 0 ? usersForKyc.map((user) => (
                    <TableRow key={user.id}>
                        <TableCell className="font-medium">{user.name}</TableCell>
                        <TableCell>{user.email}</TableCell>
                        <TableCell><Badge variant="secondary">{user.role}</Badge></TableCell>
                        <TableCell className="flex justify-center gap-2">
                            <Button variant="outline" size="sm" onClick={() => handleKycAction(user.id, 'passed')} className="text-green-600 border-green-600 hover:bg-green-50 hover:text-green-700">
                                <Check className="h-4 w-4 mr-1" /> Verify
                            </Button>
                            <Button variant="outline" size="sm" onClick={() => handleKycAction(user.id, 'failed')} className="text-red-600 border-red-600 hover:bg-red-50 hover:text-red-700">
                                <X className="h-4 w-4 mr-1" /> Reject
                            </Button>
                        </TableCell>
                    </TableRow>
                 )) : (
                    <TableRow>
                        <TableCell colSpan={4} className="text-center h-24 text-muted-foreground">
                            No users awaiting KYC verification.
                        </TableCell>
                    </TableRow>
                 )}
              </TableBody>
            </Table>
          </TabsContent>
        </Tabs>
      </CardContent>
    </Card>
  );
}
