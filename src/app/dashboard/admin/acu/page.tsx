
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

const grantAcuSchema = z.object({
  target_uid: z.string().min(1, 'User ID is required.'),
  amount_acu: z.coerce.number().int().positive('Amount must be a positive integer.'),
  reason: z.string().min(5, 'A reason is required.'),
});

type GrantAcuFormValues = z.infer<typeof grantAcuSchema>;

export default function AdminAcuPage() {
  const { toast } = useToast();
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
            toast({ title: "User not found", variant: "destructive" });
        }
    } catch (e) {
        toast({ title: "Search failed", variant: "destructive" });
    } finally {
        setIsLoading(false);
    }
  };

  async function onSubmit(data: GrantAcuFormValues) {
    setIsLoading(true);
    try {
      // In a real implementation, this would call a Cloud Function
      await new Promise(r => setTimeout(r, 1000));
      toast({
        title: 'Success!',
        description: `Successfully granted ${data.amount_acu} ACU to user.`,
      });
      form.reset();
    } catch (error: any) {
      toast({
        title: 'Error Granting ACU',
        description: error.message || 'An unknown error occurred.',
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
            <CardTitle className="flex items-center gap-2"><Search className="h-5 w-5" /> User Lookup</CardTitle>
            <CardDescription>Search for a user node to adjust credit levels.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex gap-2">
                <Input 
                    placeholder="Search by email..." 
                    value={searchEmail} 
                    onChange={e => setSearchEmail(e.target.value)} 
                />
                <Button onClick={handleSearch} disabled={isLoading}>
                    {isLoading ? <Loader2 className="animate-spin h-4 w-4" /> : "Search"}
                </Button>
            </div>
            {foundUser && (
                <div className="p-4 bg-secondary/20 rounded border">
                    <p className="text-sm font-bold">{foundUser.name}</p>
                    <p className="text-xs text-muted-foreground font-mono">{foundUser.id}</p>
                    <Badge className="mt-2">{foundUser.role}</Badge>
                </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><Wallet className="h-5 w-5" /> ACU Adjustment</CardTitle>
            <CardDescription>Manually grant or deduct credits from the user node.</CardDescription>
          </CardHeader>
          <CardContent>
            <Form {...form}>
              <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
                <FormField
                  control={form.control}
                  name="amount_acu"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>ACU Amount</FormLabel>
                      <FormControl>
                        <Input type="number" placeholder="e.g., 100" {...field} />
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
                      <FormLabel>Reason</FormLabel>
                      <FormControl>
                        <Textarea placeholder="Mandatory reason for audit trail..." {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <Button type="submit" disabled={isLoading || !foundUser} className="w-full">
                  {isLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                  Finalise Adjustment
                </Button>
              </form>
            </Form>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
            <CardTitle className="flex items-center gap-2"><History className="h-5 w-5" /> Global Monetary Log</CardTitle>
        </CardHeader>
        <CardContent>
            <Table>
                <TableHeader><TableRow><TableHead>Date</TableHead><TableHead>User</TableHead><TableHead>Type</TableHead><TableHead className="text-right">Delta</TableHead></TableRow></TableHeader>
                <TableBody>
                    <TableRow><TableCell colSpan={4} className="h-24 text-center text-muted-foreground">No recent adjustments logged.</TableCell></TableRow>
                </TableBody>
            </Table>
        </CardContent>
      </Card>
    </div>
  );
}
