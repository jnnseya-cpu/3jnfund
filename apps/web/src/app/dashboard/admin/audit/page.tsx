// src/app/dashboard/admin/audit/page.tsx
'use client';

import React, { useEffect, useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Loader2, ShieldCheck, User, Clock, Fingerprint } from 'lucide-react';
import { adminGetAuditLogs } from '@/lib/api-frontend-services';
import { format } from 'date-fns';

export default function AuditLogsPage() {
  const [logs, setLogs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
        try {
            const data = await adminGetAuditLogs();
            setLogs(data.logs || []);
        } catch (e) {
            console.error(e);
        } finally {
            setLoading(false);
        }
    }
    load();
  }, []);

  return (
    <div className="space-y-10">
      <CardHeader className="p-0">
        <div className="flex items-center gap-3 mb-2">
            <ShieldCheck className="text-primary h-5 w-5" />
            <span className="text-xs font-bold text-primary"></span>
        </div>
        <CardTitle className="text-4xl font-bold">Audit log</CardTitle>
        <CardDescription className="text-xs font-bold opacity-60">Immutable digital ledger of all high-alpha platform mutations.</CardDescription>
      </CardHeader>

      <Card className="border-primary/10 shadow-2xl">
        <CardContent className="p-0">
            <Table>
                <TableHeader className="bg-muted/50"><TableRow>
                    <TableHead className="text-xs font-bold pl-8">Timestamp</TableHead>
                    <TableHead className="text-xs font-bold">Actor</TableHead>
                    <TableHead className="text-xs font-bold">Action</TableHead>
                    <TableHead className="text-xs font-bold text-center pr-8">Risk</TableHead>
                </TableRow></TableHeader>
                <TableBody>
                    {loading ? (
                        <TableRow><TableCell colSpan={4} className="text-center h-48"><Loader2 className="animate-spin mx-auto text-primary" /></TableCell></TableRow>
                    ) : logs.length > 0 ? logs.map((log) => (
                        <TableRow key={log.id} className="hover:bg-primary/5 transition-colors">
                            <TableCell className="pl-8 py-4">
                                <div className="flex items-center gap-2 text-muted-foreground">
                                    <Clock size={12} />
                                    <span className="text-xs font-bold">{log.timestamp ? format(new Date(log.timestamp), 'MMM dd, HH:mm:ss') : 'LIVE'}</span>
                                </div>
                            </TableCell>
                            <TableCell>
                                <div className="flex items-center gap-2">
                                    <User size={12} className="text-primary" />
                                    <span className="text-xs font-bold">{log.actorUid.slice(0, 12)}</span>
                                </div>
                            </TableCell>
                            <TableCell>
                                <div className="space-y-1">
                                    <p className="text-xs font-bold">{log.action.replace(/_/g, ' ')}</p>
                                    <p className="text-xs font-bold text-muted-foreground opacity-60">{log.entityType}: {log.entityId.slice(0,12)}</p>
                                </div>
                            </TableCell>
                            <TableCell className="text-center pr-8">
                                <Badge variant={log.riskLevel === 'HIGH' ? 'destructive' : 'outline'} className="text-xs font-bold h-5">
                                    {log.riskLevel || 'LOW'}
                                </Badge>
                            </TableCell>
                        </TableRow>
                    )) : (<TableRow><TableCell colSpan={4} className="h-48 text-center text-xs font-bold opacity-30">ledger empty.</TableCell></TableRow>)}
                </TableBody>
            </Table>
        </CardContent>
      </Card>
    </div>
  );
}
