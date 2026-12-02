
'use client';

import { FormDescription } from '@/components/ui/form';
import { useState, useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Loader2, Search, Wallet, History } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { apiRequest } from '@/lib/api-client';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { useT } from '@/lib/i18n';
import { useAuth } from '@/lib/auth';

const grantAcuSchema = z.object({
  target_uid: z.string().min(1, 'User ID is required.'),
  amount_acu: z.coerce.number().int().positive('Amount must be a positive integer.'),
  reason: z.string().min(5, 'A reason is required.'),
});

type GrantAcuFormValues = z.infer<typeof grantAcuSchema>;

export default function AdminAcuPage() {
  const { toast } = useToast();
  const t = useT();
  const { user: me, refreshUser } = useAuth();
  const [isLoading, setIsLoading] = useState(false);
  const [searchEmail, setSearchEmail] = useState('');
  const [foundUser, setFoundUser] = useState<any>(null);

  const form = useForm<GrantAcuFormValues>({
    resolver: zodResolver(grantAcuSchema),
  });

  const handleSearch = async () => {
    if (!searchEmail) return;
    setIsLoading(true);
    try {
        const { users } = await apiRequest<{ users: any[] }>('/admin/users');
        const user = users.find(u => u.email.toLowerCase() === searchEmail.toLowerCase());
        if (user) {
            setFoundUser(user);
            form.setValue('target_uid', user.id);
        } else {
            toast({ title: t('User not found'), variant: "destructive" });
        }
    } catch (e) {
        toast({ title: t('Search failed'), variant: "destructive" });
    } finally {
        setIsLoading(false);
    }
  };

  async function onSubmit(data: GrantAcuFormValues) {
    setIsLoading(true);
    try {
      // Grants the credits on the server (ledger entry, balance, notice and email to the user, audit log).
      const r = await apiRequest<{ ok: boolean; balanceAfter: number }>('/admin/acu/grant', {
        method: 'POST',
        body: { userId: data.target_uid, amount_acu: data.amount_acu, reason: data.reason },
      });
      toast({
        title: t('Success!'),
        description: t('Successfully granted {n} ACU to user.', { n: data.amount_acu }) + ' ' + t('New balance: {n} ACU', { n: r.balanceAfter }),
      });
      setFoundUser((u: any) => (u ? { ...u, wallet: { ...(u.wallet ?? {}), totalAcuBalance: r.balanceAfter } } : u));
      // Granted to yourself: show your new balance straight away.
      if (data.target_uid === me?.id) void refreshUser();
      form.reset({ target_uid: data.target_uid, amount_acu: undefined as unknown as number, reason: '' });
    } catch (error: any) {
      toast({
        title: t('Error Granting ACU'),
        description: error.message ? t(error.message) : t('An unknown error occurred.'),
        variant: 'destructive',
      });
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="grid lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><Search className="h-5 w-5" /> {t('User Lookup')}</CardTitle>
            <CardDescription>{t('Search for a user to adjust credit levels.')}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex gap-2">
                <Input 
                    placeholder={t('Search by email...')}
                    value={searchEmail} 
                    onChange={e => setSearchEmail(e.target.value)} 
                />
                <Button onClick={handleSearch} disabled={isLoading}>
                    {isLoading ? <Loader2 className="animate-spin h-4 w-4" /> : t('Search')}
                </Button>
            </div>
            {foundUser && (
                <div className="p-4 bg-secondary/20 rounded border">
                    <p className="text-sm font-bold">{foundUser.name}</p>
                    <p className="text-xs text-muted-foreground font-mono">{foundUser.id}</p>
                    <Badge className="mt-2">{foundUser.role}</Badge>
                    <p className="mt-2 text-sm">{t('Balance')}: <strong>{(foundUser.wallet?.totalAcuBalance ?? 0).toLocaleString()} ACU</strong></p>
                </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><Wallet className="h-5 w-5" /> {t('ACU Adjustment')}</CardTitle>
            <CardDescription>{t('Manually grant or deduct credits from the user.')}</CardDescription>
          </CardHeader>
          <CardContent>
            <Form {...form}>
              <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
                <FormField
                  control={form.control}
                  name="amount_acu"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{t('ACU Amount')}</FormLabel>
                      <FormControl>
                        <Input type="number" placeholder={t('e.g., 100')} {...field} />
                      </FormControl>
                      <FormDescription>100 ACU = $1.00 USD</FormDescription>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="reason"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{t('Reason')}</FormLabel>
                      <FormControl>
                        <Textarea placeholder={t('Mandatory reason for audit trail...')} {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <Button type="submit" disabled={isLoading || !foundUser} className="w-full">
                  {isLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                  {t('Finalise Adjustment')}
                </Button>
              </form>
            </Form>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
            <CardTitle className="flex items-center gap-2"><History className="h-5 w-5" /> {t('Global Monetary Log')}</CardTitle>
        </CardHeader>
        <CardContent>
            <Table>
                <TableHeader><TableRow><TableHead>{t('Date')}</TableHead><TableHead>{t('User')}</TableHead><TableHead>{t('Type')}</TableHead><TableHead className="text-right">{t('Change')}</TableHead></TableRow></TableHeader>
                <TableBody>
                    <TableRow><TableCell colSpan={4} className="h-24 text-center text-muted-foreground">{t('No recent adjustments logged.')}</TableCell></TableRow>
                </TableBody>
            </Table>
        </CardContent>
      </Card>
    </div>
  );
}
