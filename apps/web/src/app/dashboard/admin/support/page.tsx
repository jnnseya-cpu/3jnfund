
'use client';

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
import { Eye } from 'lucide-react';
import Link from 'next/link';
import { useToast } from '@/hooks/use-toast';
import { useT } from '@/lib/i18n';

const tickets: any[] = [];

const disputes: any[] = [];

export default function SupportPage() {
  const { toast } = useToast();
  const t = useT();

  const handleViewTicket = (ticketId: string) => {
    toast({
      title: t('Viewing Ticket'),
      description: t('Opening ticket {id}... (Feature in development)', { id: ticketId }),
    });
  };

  const handleReviewDispute = (disputeId: string) => {
     toast({
      title: t('Reviewing Dispute'),
      description: t('Opening dispute {id} for review... (Feature in development)', { id: disputeId }),
    });
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t('Support & Disputes')}</CardTitle>
        <CardDescription>
          {t('Manage user support tickets and resolve investment disputes.')}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <Tabs defaultValue="tickets">
          <TabsList>
            <TabsTrigger value="tickets">{t('Support Tickets')}</TabsTrigger>
            <TabsTrigger value="disputes">{t('Disputes')}</TabsTrigger>
          </TabsList>
          <TabsContent value="tickets">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t('Ticket ID')}</TableHead>
                  <TableHead>{t('Subject')}</TableHead>
                  <TableHead>{t('User')}</TableHead>
                  <TableHead>{t('Status')}</TableHead>
                  <TableHead>{t('Priority')}</TableHead>
                  <TableHead className="text-right">{t('Actions')}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {tickets.length > 0 ? tickets.map((ticket) => (
                  <TableRow key={ticket.id}>
                    <TableCell className="font-mono">{ticket.id}</TableCell>
                    <TableCell className="font-medium">{ticket.subject}</TableCell>
                    <TableCell>{ticket.user}</TableCell>
                    <TableCell>
                      <Badge variant={ticket.status === 'Open' ? 'destructive' : ticket.status === 'In Progress' ? 'secondary' : 'default'}>
                        {ticket.status}
                      </Badge>
                    </TableCell>
                    <TableCell>
                        <Badge variant="outline">{ticket.priority}</Badge>
                    </TableCell>
                    <TableCell className="text-right">
                       <Button variant="outline" size="sm" onClick={() => handleViewTicket(ticket.id)}>
                            <Eye className="h-4 w-4 mr-1" />
                            {t('View')}
                        </Button>
                    </TableCell>
                  </TableRow>
                )) : (
                    <TableRow>
                        <TableCell colSpan={6} className="h-24 text-center text-muted-foreground">
                            {t('No tickets found.')}
                        </TableCell>
                    </TableRow>
                )}
              </TableBody>
            </Table>
          </TabsContent>
          <TabsContent value="disputes">
            <Table>
                <TableHeader>
                    <TableRow>
                    <TableHead>{t('Dispute ID')}</TableHead>
                    <TableHead>{t('Type')}</TableHead>
                    <TableHead>{t('Project')}</TableHead>
                    <TableHead>{t('Amount')}</TableHead>
                    <TableHead>{t('Status')}</TableHead>
                    <TableHead className="text-right">{t('Actions')}</TableHead>
                    </TableRow>
                </TableHeader>
                <TableBody>
                    {disputes.length > 0 ? disputes.map((dispute) => (
                        <TableRow key={dispute.id}>
                            <TableCell className="font-mono">{dispute.id}</TableCell>
                            <TableCell>{dispute.type}</TableCell>
                            <TableCell>{dispute.project}</TableCell>
                            <TableCell>{dispute.amount}</TableCell>
                            <TableCell>
                               <Badge variant="destructive">{dispute.status}</Badge>
                            </TableCell>
                            <TableCell className="text-right">
                                <Button variant="outline" size="sm" onClick={() => handleReviewDispute(dispute.id)}>
                                    {t('Review')}
                                </Button>
                            </TableCell>
                        </TableRow>
                    )) : (
                         <TableRow>
                            <TableCell colSpan={6} className="h-24 text-center text-muted-foreground">
                                {t('No disputes found.')}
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
