// src/app/dashboard/admin/ai-costs/page.tsx
'use client';

import React, { useEffect, useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Loader2, Zap, Cpu, DollarSign, Activity } from 'lucide-react';
import { adminGetAiMetrics } from '@/lib/api-frontend-services';
import type { AiRequestNode } from '@3jn/shared/types';
import { formatCurrency } from '@/lib/utils';

/** AI calls cost fractions of a cent to a few cents: show them precisely, not rounded to whole dollars. */
const usd = (v: number, digits: number) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: 2, maximumFractionDigits: digits }).format(v || 0);
import { useI18n } from '@/lib/i18n';
import { localeOf } from '@3jn/shared/i18n';

export default function AiCostsPage() {
  const { t, lang } = useI18n();
  const locale = localeOf(lang);
  const [requests, setRequests] = useState<AiRequestNode[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
        try {
            const data = await adminGetAiMetrics();
            setRequests(data.requests || []);
        } catch (e) {
            console.error(e);
        } finally {
            setLoading(false);
        }
    }
    load();
  }, []);

  const totalCost = requests.reduce((sum, r) => sum + (r.providerCost || 0), 0);
  const totalAcu = requests.reduce((sum, r) => sum + (r.acuCharged || 0), 0);
  const profitMargin = totalAcu > 0 ? ((totalAcu * 0.01 - totalCost) / (totalAcu * 0.01)) * 100 : 0;

  return (
    <div className="space-y-10">
      <CardHeader className="p-0">
        <div className="flex items-center gap-3 mb-2">
            <Zap className="text-primary h-5 w-5 animate-pulse" />
            <span className="text-xs font-bold text-primary">{t('AI Monetization Engine')}</span>
        </div>
        <CardTitle className="text-4xl font-bold">{t('AI Metrics Command')}</CardTitle>
      </CardHeader>

      <div className="grid gap-6 md:grid-cols-3">
          <Card className="bg-[#020617] text-white border-none p-8">
              <p className="text-xs font-bold opacity-40 mb-4">{t('Total Consumption')}</p>
              <div className="text-4xl font-bold">{totalAcu.toLocaleString(locale)} ACU</div>
              <p className="text-xs font-mono opacity-50 mt-2">{t('VALUE: {value}', { value: formatCurrency(totalAcu * 0.01) })}</p>
          </Card>
          <Card className="border-primary/10 p-8">
              <p className="text-xs font-bold opacity-40 mb-4 text-muted-foreground">{t('Provider Overhead')}</p>
              <div className="text-4xl font-bold text-red-600">{usd(totalCost, 2)}</div>
              <p className="text-xs font-bold text-red-600 mt-2">{t('100% WHOLE NUMBER NODES')}</p>
          </Card>
          <Card className="border-primary/10 p-8">
              <p className="text-xs font-bold opacity-40 mb-4 text-muted-foreground">{t('Operational Alpha')}</p>
              <div className="text-4xl font-bold text-green-600">{t('{n}%', { n: profitMargin.toLocaleString(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 }) })}</div>
              <p className="text-xs font-bold text-green-600 mt-2">{t('Priced at 3× AI provider cost')}</p>
          </Card>
      </div>

      <Card className="border-primary/10 shadow-2xl">
        <CardHeader className="border-b bg-secondary/5 py-4 px-8">
            <CardTitle className="text-xs font-bold flex items-center gap-2"><Activity className="text-primary"/> {t('AI Log')}</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
            <Table>
                <TableHeader className="bg-muted/30"><TableRow>
                    <TableHead className="text-xs font-bold pl-8">{t('Agent Feature')}</TableHead>
                    <TableHead className="text-xs font-bold">{t('Model')}</TableHead>
                    <TableHead className="text-xs font-bold text-right">{t('Tokens (In/Out)')}</TableHead>
                    <TableHead className="text-xs font-bold text-right">{t('Cost')}</TableHead>
                    <TableHead className="text-xs font-bold text-right pr-8">{t('Charged (ACU)')}</TableHead>
                </TableRow></TableHeader>
                <TableBody>
                    {loading ? (
                        <TableRow><TableCell colSpan={5} className="text-center h-48"><Loader2 className="animate-spin mx-auto text-primary" /></TableCell></TableRow>
                    ) : requests.length > 0 ? requests.map((req, i) => (
                        <TableRow key={i} className="hover:bg-primary/5 transition-colors">
                            <TableCell className="pl-8">
                                <div className="font-bold text-xs">{req.feature.replace(/_/g, ' ')}</div>
                                <div className="text-xs font-bold text-muted-foreground">{req.status}</div>
                            </TableCell>
                            <TableCell><Badge variant="outline" className="border-primary/20 text-xs font-bold">{req.model}</Badge></TableCell>
                            <TableCell className="text-right font-mono text-xs font-bold">{req.inputTokens} / {req.outputTokens}</TableCell>
                            <TableCell className="text-right font-bold text-xs text-red-600">{usd(req.providerCost, 4)}</TableCell>
                            <TableCell className="text-right pr-8 font-bold text-xs text-primary">{req.acuCharged.toLocaleString(locale)}</TableCell>
                        </TableRow>
                    )) : (<TableRow><TableCell colSpan={5} className="h-48 text-center text-xs font-bold opacity-30">{t('No intelligence consumed.')}</TableCell></TableRow>)}
                </TableBody>
            </Table>
        </CardContent>
      </Card>
    </div>
  );
}
