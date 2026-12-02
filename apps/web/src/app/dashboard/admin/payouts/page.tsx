'use client';

import { ManualRefunds } from '@/components/manual-refunds';
import React, { useEffect, useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';
import { Loader2 } from 'lucide-react';
import { apiRequest } from '@/lib/api-client';
import { useT } from '@/lib/i18n';

type CampaignRow = {
  id: string;
  title: string;
  owner: {
    name: string;
    email: string;
    stripeAccountId?: string;
    stripe_onboard_status?: string;
  };
  raisedAmount: number;
  currency: string;
  investorCount: number;
};

export default function PayoutsAdminPage() {
  const [rows, setRows] = useState<CampaignRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const { toast } = useToast();
  const t = useT();

  async function fetchPending() {
    setLoading(true);
    try {
      const data = await apiRequest<{ campaigns: any[] }>('/admin/payouts/pending');
      setRows(data.campaigns || []);
    } catch (err) {
      toast({ title: t('Failed to load pending campaigns'), variant: 'destructive' });
    } finally {
      setLoading(false);
    }
  }
  
  useEffect(() => {
    fetchPending();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function doAction(id: string, action: 'release' | 'refund') {
    const question = action === 'release'
      ? t('Are you sure you want to release campaign {id}? This is a stubbed action.', { id })
      : t('Are you sure you want to refund campaign {id}? This is a stubbed action.', { id });
    if (!confirm(question)) return;
    setActionLoading(id + ':' + action);
    try {
      // Stub the action
      await new Promise(resolve => setTimeout(resolve, 1000));
      toast({
          title: action === 'release' ? t('Release Succeeded') : t('Refund Succeeded'),
          description: action === 'release'
            ? t('Release for campaign {id} was successful.', { id })
            : t('Refund for campaign {id} was successful.', { id })
      });
      fetchPending();
    } catch (err: any) {
      toast({ title: t('Action failed: {error}', { error: err?.message ? t(err.message) : String(err) }), variant: 'destructive'});
    } finally {
      setActionLoading(null);
    }
  }

  return (
    <div className="space-y-6">
       <ManualRefunds />
       <Card>
            <CardHeader className="flex-row items-center justify-between">
                <div>
                    <CardTitle>{t('Pending Payouts')}</CardTitle>
                    <CardDescription>
                        {t('Review and process payouts for successfully funded campaigns with completed owner onboarding.')}
                    </CardDescription>
                </div>
                 <Button
                    onClick={fetchPending}
                    disabled={loading}
                >
                    {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                    {t('Refresh')}
                </Button>
            </CardHeader>
            <CardContent>
                 <div className="bg-card dark:bg-gray-800 rounded-lg overflow-x-auto">
                    <Table>
                        <TableHeader>
                        <TableRow>
                            <TableHead>{t('Campaign')}</TableHead>
                            <TableHead>{t('Owner')}</TableHead>
                            <TableHead>{t('Onboarding')}</TableHead>
                            <TableHead className="text-right">{t('Total Raised')}</TableHead>
                            <TableHead className="text-center">{t('Investors')}</TableHead>
                            <TableHead className="text-center">{t('Actions')}</TableHead>
                        </TableRow>
                        </TableHeader>
                        <TableBody>
                        {rows.map((r) => (
                            <TableRow key={r.id}>
                            <TableCell className="font-medium">{r.title}</TableCell>
                            <TableCell>{r.owner?.email}</TableCell>
                            <TableCell>
                                <Badge variant={r.owner?.stripe_onboard_status === 'completed' ? 'default' : 'secondary'}>
                                {t(r.owner?.stripe_onboard_status || 'pending')}
                                </Badge>
                                <div className="text-xs text-muted-foreground mt-1 font-mono">{r.owner?.stripeAccountId || '—'}</div>
                            </TableCell>
                            <TableCell className="text-right font-mono">{(r.raisedAmount / 100).toFixed(2)} {r.currency?.toUpperCase() || 'USD'}</TableCell>
                            <TableCell className="text-center">{r.investorCount}</TableCell>
                            <TableCell className="text-center space-x-2">
                                <Button
                                size="sm"
                                variant="outline"
                                onClick={() => doAction(r.id, 'release')}
                                disabled={actionLoading !== null || r.owner?.stripe_onboard_status !== 'completed'}
                                >
                                {actionLoading === r.id + ':release' ? <Loader2 className="animate-spin" /> : t('Release')}
                                </Button>
                                <Button
                                size="sm"
                                variant="destructive"
                                onClick={() => doAction(r.id, 'refund')}
                                disabled={actionLoading !== null}
                                >
                                {actionLoading === r.id + ':refund' ? <Loader2 className="animate-spin" /> : t('Refund')}
                                </Button>
                            </TableCell>
                            </TableRow>
                        ))}
                        {!rows.length && !loading && (
                            <TableRow>
                            <TableCell colSpan={6} className="p-6 text-center text-muted-foreground">{t('No pending payouts found.')}</TableCell>
                            </TableRow>
                        )}
                         {loading && (
                             <TableRow>
                                <TableCell colSpan={6} className="p-6 text-center text-muted-foreground">
                                    <Loader2 className="mx-auto h-6 w-6 animate-spin" />
                                </TableCell>
                            </TableRow>
                         )}
                        </TableBody>
                    </Table>
                </div>
            </CardContent>
        </Card>
    </div>
  );
}
