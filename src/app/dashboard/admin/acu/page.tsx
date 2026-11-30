
'use client';

import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Form, FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Loader2 } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { getFunctions, httpsCallable } from 'firebase/functions';

const grantAcuSchema = z.object({
  target_uid: z.string().min(1, 'User ID is required.'),
  amount_acu: z.coerce.number().int().positive('Amount must be a positive integer.'),
  reason: z.string().min(5, 'A reason is required.'),
});

type GrantAcuFormValues = z.infer<typeof grantAcuSchema>;

export default function AdminAcuPage() {
  const { toast } = useToast();
  const [isLoading, setIsLoading] = useState(false);
  const functions = getFunctions();
  const adminGrantAcu = httpsCallable(functions, 'adminGrantAcu');

  const form = useForm<GrantAcuFormValues>({
    resolver: zodResolver(grantAcuSchema),
  });

  async function onSubmit(data: GrantAcuFormValues) {
    setIsLoading(true);
    try {
      const result = await adminGrantAcu(data);
      toast({
        title: 'Success!',
        description: (result.data as any).message,
      });
      form.reset({ target_uid: data.target_uid, amount_acu: 0, reason: '' });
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
    <Card>
      <CardHeader>
        <CardTitle>ACU Management</CardTitle>
        <CardDescription>Manually grant AI Credit Units (ACU) to users.</CardDescription>
      </CardHeader>
      <CardContent>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6 max-w-lg">
            <FormField
              control={form.control}
              name="target_uid"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Target User ID</FormLabel>
                  <FormControl>
                    <Input placeholder="Enter user's UID" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="amount_acu"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>ACU to Grant</FormLabel>
                  <FormControl>
                    <Input type="number" placeholder="e.g., 1000" {...field} />
                  </FormControl>
                   <FormDescription>100 ACU = $1.00</FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="reason"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Reason for Grant</FormLabel>
                  <FormControl>
                    <Textarea placeholder="e.g., Customer service resolution, beta tester reward..." {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <Button type="submit" disabled={isLoading}>
              {isLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Grant ACU
            </Button>
          </form>
        </Form>
      </CardContent>
    </Card>
  );
}
