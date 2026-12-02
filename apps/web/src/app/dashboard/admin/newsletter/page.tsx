
'use client';

import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Loader2, Send, Eye, AlertCircle, History } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { useAuth } from '@/lib/auth';
import type { User as AppUser } from '@3jn/shared/types';
import { Alert, AlertTitle, AlertDescription } from '@/components/ui/alert';
import Link from 'next/link';
import { previewNewsletter, sendNewsletter, type NewsletterRequest } from '@/lib/api-frontend-services';
import { useT } from '@/lib/i18n';

// --- Main Component ---

const makeNewsletterSchema = (t: (text: string) => string) => z.object({
  audience: z.enum(['all_users', 'investors', 'project_owners', 'filtered_users']),
  topic: z.string().min(3, t('Topic is required.')),
  subject: z.string().optional(),
  message: z.string().min(20, t('Message body must be at least 20 characters.')),
  ctaUrl: z.string().url(t('Must be a valid URL.')).optional().or(z.literal('')),
  ctaLabel: z.string().optional(),
});

type NewsletterFormValues = z.infer<ReturnType<typeof makeNewsletterSchema>>;

export default function AdminNewslettersPage() {
  const { user, loading: userLoading } = useAuth();
  const [previewHtml, setPreviewHtml] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [previewing, setPreviewing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const { toast } = useToast();
  const t = useT();

  const appUser = user as AppUser | null;
  const isAdmin = appUser?.role === 'ADMIN' || appUser?.role === 'SUPER_ADMIN';

  const form = useForm<NewsletterFormValues>({
    resolver: zodResolver(makeNewsletterSchema(t)),
    defaultValues: {
      audience: "investors",
      topic: "",
      subject: "",
      message: "",
      ctaUrl: "",
      ctaLabel: "",
    },
  });

  const handlePreview = async (values: NewsletterFormValues) => {
    setError(null);
    setSuccessMsg(null);
    setPreviewing(true);
    try {
      const res = await previewNewsletter(values);
      setPreviewHtml(res.html);
      if (!form.getValues('subject')) {
        form.setValue('subject', res.subject);
      }
      toast({ title: t('Preview Generated') });
    } catch (err: any) {
      setError(err.message ?? "Preview failed");
      toast({ title: t('Error'), description: t(err.message), variant: 'destructive'});
    } finally {
      setPreviewing(false);
    }
  };

  const handleSend = async (values: NewsletterFormValues) => {
    setError(null);
    setSuccessMsg(null);
    setSending(true);
    toast({ title: t("Sending Newsletter..."), description: t("Your message is being queued.") });
    try {
      const res = await sendNewsletter(values);
      setSuccessMsg(t('Newsletter queued with ID {id}', { id: res.id }));
      toast({ title: t("Newsletter Queued!"), description: t("Your newsletter will be sent shortly.")});
      form.reset();
      setPreviewHtml(null);
    } catch (err: any) {
      setError(err.message ?? "Send failed");
       toast({ title: t('Error'), description: t(err.message), variant: 'destructive'});
    } finally {
      setSending(false);
    }
  };
  
  if (userLoading) {
    return <div className="p-6"><Loader2 className="animate-spin" /></div>;
  }

  if (!isAdmin) {
    return (
      <div className="p-6">
        <Alert variant="destructive">
            <AlertCircle className="h-4 w-4" />
            <AlertTitle>{t('Access Denied')}</AlertTitle>
            <AlertDescription>{t('You do not have permission to access the newsletter composer.')}</AlertDescription>
        </Alert>
      </div>
    );
  }

  return (
    <div className="grid lg:grid-cols-3 gap-8 items-start">
      <div className="lg:col-span-1">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle>{t('Newsletter Composer')}</CardTitle>
              <CardDescription>{t('Create and send targeted email communications.')}</CardDescription>
            </div>
             <Button variant="outline" size="sm" asChild>
                <Link href="/dashboard/admin/newsletter/history"><History className="mr-2 h-4 w-4" /> {t('History')}</Link>
             </Button>
          </CardHeader>
          <CardContent>
            <Form {...form}>
              <form className="space-y-6">
                 <FormField
                  control={form.control}
                  name="audience"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{t('Audience')}</FormLabel>
                      <Select onValueChange={field.onChange} defaultValue={field.value}>
                        <FormControl><SelectTrigger><SelectValue /></SelectTrigger></FormControl>
                        <SelectContent>
                          <SelectItem value="investors">{t('Investors')}</SelectItem>
                          <SelectItem value="project_owners">{t('Project Owners')}</SelectItem>
                          <SelectItem value="filtered_users" disabled>{t('Filtered Users (coming soon)')}</SelectItem>
                           {appUser?.role === 'SUPER_ADMIN' && <SelectItem value="all_users">{t('All Users')}</SelectItem>}
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField control={form.control} name="topic" render={({ field }) => (<FormItem><FormLabel>{t('Topic')}</FormLabel><FormControl><Input placeholder={t('New features, compliance update...')} {...field} /></FormControl><FormMessage /></FormItem>)} />
                <FormField control={form.control} name="subject" render={({ field }) => (<FormItem><FormLabel>{t('Subject (Optional)')}</FormLabel><FormControl><Input placeholder={t('AI will generate this if left blank')} {...field} /></FormControl><FormMessage /></FormItem>)} />
                <FormField control={form.control} name="message" render={({ field }) => (<FormItem><FormLabel>{t('Message')}</FormLabel><FormControl><Textarea placeholder={t('The main content of your email...')} rows={6} {...field} /></FormControl><FormMessage /></FormItem>)} />
                <FormField control={form.control} name="ctaUrl" render={({ field }) => (<FormItem><FormLabel>{t('CTA Button URL (Optional)')}</FormLabel><FormControl><Input placeholder="https://..." {...field} /></FormControl><FormMessage /></FormItem>)} />
                <FormField control={form.control} name="ctaLabel" render={({ field }) => (<FormItem><FormLabel>{t('CTA Button Text (Optional)')}</FormLabel><FormControl><Input placeholder={t('e.g., Learn More')} {...field} /></FormControl><FormMessage /></FormItem>)} />
                
                <div className="flex gap-4">
                     <Button type="button" variant="outline" onClick={form.handleSubmit(handlePreview)} disabled={previewing || sending}>
                      {previewing ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Eye className="mr-2 h-4 w-4" />}
                      {t('Preview')}
                    </Button>
                     <Button type="button" onClick={form.handleSubmit(handleSend)} disabled={sending || previewing}>
                      {sending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Send className="mr-2 h-4 w-4" />}
                      {t('Send Newsletter')}
                    </Button>
                </div>
              </form>
            </Form>
          </CardContent>
        </Card>
      </div>

      <div className="lg:col-span-2">
        <Card>
          <CardHeader>
              <CardTitle>{t('Email Preview')}</CardTitle>
              <CardDescription>{t('This is how the email will appear to users.')}</CardDescription>
          </CardHeader>
          <CardContent>
            {(error || successMsg) && (
                <Alert variant={error ? 'destructive' : 'default'} className="mb-4">
                    <AlertCircle className="h-4 w-4" />
                    <AlertTitle>{error ? t('Error') : t('Success')}</AlertTitle>
                    <AlertDescription>{error ? t(error) : successMsg}</AlertDescription>
                </Alert>
            )}
            {previewing && <div className="flex justify-center items-center h-64"><Loader2 className="h-8 w-8 animate-spin text-primary"/></div>}
            {!previewing && !previewHtml && <div className="text-center text-muted-foreground py-20 border-2 border-dashed rounded-lg">{t('Generate a preview to see it here.')}</div>}
            {previewHtml && (
              <div
                className="border rounded-lg overflow-auto max-h-[600px] bg-card"
                dangerouslySetInnerHTML={{ __html: previewHtml }}
              />
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
