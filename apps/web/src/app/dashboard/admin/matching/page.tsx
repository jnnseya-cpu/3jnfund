
'use client';
import React, { useEffect, useState } from "react";
import { Check, X, RefreshCw, Loader2, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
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
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import type { Project } from "@3jn/shared/types";
import { cn } from "@/lib/utils";
import { apiRequest } from "@/lib/api-client";
import { useAuth } from "@/lib/auth";
import { useT } from "@/lib/i18n";

interface Match {
    investor_id: string;
    name: string;
    email: string;
    score: number;
    email_sent: boolean;
    notification_sent: boolean;
}

export default function MatchDashboard() {
  const [projects, setProjects] = useState<Project[]>([]);
  const [selectedProject, setSelectedProject] = useState<string | null>(null);
  const [matches, setMatches] = useState<Match[]>([]);
  const [loading, setLoading] = useState(true);
  const [bulkLoading, setBulkLoading] = useState(false);
  const { toast } = useToast();
  const { user } = useAuth();
  const t = useT();

  useEffect(() => {
    async function fetchProjects() {
        if (!user) return;
        setLoading(true);
        try {
            const result = await apiRequest<{ projects: Project[] }>('/admin/matching');
            setProjects(result.projects || []);
        } catch (err: any) {
            toast({ title: t("Error"), description: err.message ? t(err.message) : t("Failed to fetch projects"), variant: "destructive" });
        } finally {
            setLoading(false);
        }
    }
    fetchProjects();
  }, [user, toast, t]);

  async function fetchMatches(projectId: string) {
    if (loading) return;
    setLoading(true);
    setSelectedProject(projectId);
    setMatches([]);
    try {
      // In a real app, this would be a proxied function call.
      // For this demo, we are showing an empty state.
      setMatches([]);
    } catch (err: any) {
       toast({ title: t("Error"), description: t(err.message), variant: "destructive" });
    } finally {
      setLoading(false);
    }
  }

  const runBulkMatch = async () => {
    setBulkLoading(true);
    toast({ title: t("Bulk Matching Started"), description: t("Analyzing all active projects against investor profiles...") });
    try {
      const result = await apiRequest<{ message: string }>('/admin/matching', { method: 'POST' });
      toast({ title: t("Matching complete"), description: t(result.message) });
    } catch (err: any) {
      toast({ title: t("Error"), description: t(err.message), variant: "destructive" });
    } finally {
      setBulkLoading(false);
    }
  }

  const reNotifyInvestor = async (investorId: string, projectId: string | null) => {
    if (!projectId) return;
    try {
      await apiRequest('/admin/matching/notify', { method: 'POST', body: { investorId, projectId } });
      toast({ title: t("Notification Sent"), description: t("The investor has been re-notified."), variant: 'default' });
    } catch (err: any) {
      toast({ title: t("Error"), description: err?.message ? t(err.message) : String(err), variant: 'destructive' });
    }
  };

  if (loading) {
      return (
          <div className="flex justify-center items-center h-48 text-muted-foreground dark:text-gray-300">
             <Loader2 className="animate-spin w-8 h-8 mr-2" /> {t("Loading projects...")}
          </div>
      )
  }

  return (
    <div className="space-y-6">
      <CardHeader className="p-0 flex flex-row items-center justify-between">
          <div>
            <CardTitle className="text-3xl font-bold">{t("AI Match Dashboard")}</CardTitle>
            <CardDescription>
                {t("Run AI-powered investor matching for projects and view the results.")}
            </CardDescription>
          </div>
           <Button onClick={runBulkMatch} disabled={bulkLoading}>
              {bulkLoading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Sparkles className="mr-2 h-4 w-4" />}
              {t("Run AI Match for All Projects")}
            </Button>
      </CardHeader>

      <div className="grid md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
        {projects.map((proj) => (
          <Card
            key={proj.id}
            onClick={() => fetchMatches(proj.id)}
            className={cn(`cursor-pointer transition-all hover:shadow-md`,
              selectedProject === proj.id && "ring-2 ring-primary border-primary"
            )}
          >
            <CardHeader>
                <CardTitle className="text-lg">{proj.title}</CardTitle>
                <CardDescription>{proj.location} — {t(proj.category)}</CardDescription>
            </CardHeader>
          </Card>
        ))}
      </div>

      {loading && (
        <div className="flex justify-center items-center h-48 text-muted-foreground dark:text-gray-300">
          <Loader2 className="animate-spin w-6 h-6 mr-2" /> {t("Analyzing matches...")}
        </div>
      )}

      {!loading && selectedProject && (
        <Card>
            <CardHeader>
                <CardTitle>{t("Matched Investors for {title}", { title: projects.find(p => p.id === selectedProject)?.title ?? "" })}</CardTitle>
                <CardDescription>
                    {t("{n} investors found meeting the match threshold.", { n: matches.length })}
                </CardDescription>
            </CardHeader>
            <CardContent>
                 <Table>
                    <TableHeader>
                        <TableRow>
                        <TableHead>{t("Investor")}</TableHead>
                        <TableHead>{t("Email")}</TableHead>
                        <TableHead className="text-center">{t("Match %")}</TableHead>
                        <TableHead className="text-center">{t("Email Sent")}</TableHead>
                        <TableHead className="text-center">{t("Dashboard Notif")}</TableHead>
                        <TableHead className="text-center">{t("Actions")}</TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {matches.map((inv) => (
                        <TableRow key={inv.investor_id}>
                            <TableCell className="font-medium">{inv.name}</TableCell>
                            <TableCell>{inv.email}</TableCell>
                            <TableCell className="text-center">
                                <Badge variant={inv.score >= 0.8 ? 'default' : inv.score >= 0.6 ? 'secondary' : 'destructive'}>
                                    {Math.round(inv.score * 100)}%
                                </Badge>
                            </TableCell>
                             <TableCell className="text-center">
                                {inv.email_sent ? <Check className="text-green-600 dark:text-green-400 mx-auto w-5 h-5" /> : <X className="text-red-600 dark:text-red-400 mx-auto w-5 h-5" />}
                            </TableCell>
                            <TableCell className="text-center">
                                {inv.notification_sent ? <Check className="text-green-600 dark:text-green-400 mx-auto w-5 h-5" /> : <X className="text-red-600 dark:text-red-400 mx-auto w-5 h-5" />}
                            </TableCell>
                            <td className="p-2 text-center">
                                <Button
                                    onClick={() => reNotifyInvestor(inv.investor_id, selectedProject)}
                                    size="sm"
                                    variant="outline"
                                >
                                    <RefreshCw className="w-4 h-4 mr-1" /> {t("Resend")}
                                </Button>
                            </td>
                        </TableRow>
                        ))}
                         {matches.length === 0 && (
                            <TableRow>
                                <TableCell colSpan={6} className="text-center h-24 text-muted-foreground">
                                {t("No matching investors found for this project.")}
                                </TableCell>
                            </TableRow>
                        )}
                    </TableBody>
                </Table>
            </CardContent>
        </Card>
      )}

    </div>
  );
}
