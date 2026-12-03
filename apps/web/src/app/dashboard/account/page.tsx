
// src/app/dashboard/account/page.tsx
'use client';

import { NotificationPreferences } from '@/components/notification-preferences';
import { BankLinkCard } from '@/components/bank-link';
import { TwoStepSettings } from '@/components/two-step-settings';
import { CurrencyPicker } from '@/lib/currency';
import { Suspense } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useAuth } from '@/lib/auth';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { getInitials } from '@/lib/utils';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { Upload, Loader2, CheckCircle2, XCircle, User, Landmark, Pencil } from 'lucide-react';
import React, { useState, useEffect, useRef } from 'react';
import { useToast } from '@/hooks/use-toast';
import { countries } from '@/lib/countries';
import { Alert, AlertTitle, AlertDescription } from '@/components/ui/alert';
import { StripeOnboard } from '@/components/stripe-onboard';
import type { User as AppUser, KycApplication } from '@3jn/shared/types';
import { updateUserProfile, submitKycApplication, getMyKycApplication } from '@/lib/api-frontend-services';
import { useSearchParams } from 'next/navigation';
import { uploadFile } from '@/lib/storage-service';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import { useT } from '@/lib/i18n';

const profileFormSchema = z.object({
  name: z.string().min(2, "Name must be at least 2 characters."),
  bio: z.string().max(2000).optional(),
  country: z.string().optional(),
});

type ProfileFormValues = z.infer<typeof profileFormSchema>;

function VerificationTab() {
  const t = useT();
  const { user, refreshUser } = useAuth();
  const { toast } = useToast();
  const [kycApp, setKycApp] = useState<KycApplication | null>(null);
  const [loadingApp, setLoadingApp] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  
  const appUser = user as AppUser;
  const isProjectOwner = appUser?.role === 'PROJECT_OWNER';

  useEffect(() => {
    async function loadApp() {
        try {
            const data = await getMyKycApplication();
            if (data && (data as any).status !== "NOT_STARTED") {
                setKycApp(data);
            }
        } catch (e) {
            console.error(e);
        } finally {
            setLoadingApp(false);
        }
    }
    loadApp();
  }, []);
  
  // Verification happens on the dedicated /kyc page with real document uploads.
  const handleKycSubmit = async () => {
    window.location.href = '/kyc';
  };

  if (loadingApp) return <div className="flex h-64 items-center justify-center"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>;

  return (
    <Card className="border-primary/10 shadow-xl">
      <CardHeader className="bg-secondary/10 border-b">
          <CardTitle className="text-sm font-bold">{t('Verification')}</CardTitle>
          <CardDescription className="text-xs font-bold opacity-60">{t('Authorize your identity to enable global capital payments.')}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-12 pt-8">
          <div className="space-y-4">
              <h3 className="text-xs font-bold flex items-center gap-2 text-primary"><div className="h-1.5 w-1.5 bg-primary" /> {t('Individual KYC')}</h3>
              
              {appUser.kycStatus === 'passed' ? (
                  <Alert className="bg-green-50 border-green-200 text-green-800">
                      <CheckCircle2 className="h-4 w-4 text-green-600" />
                      <AlertTitle className="text-xs font-bold">{t('Verified')}</AlertTitle>
                      <AlertDescription className="text-xs font-bold">{t('node active. Capital payments enabled.')}</AlertDescription>
                  </Alert>
              ) : appUser.kycStatus === 'SUBMITTED' ? (
                  <Alert className="bg-amber-50 border-amber-200 text-amber-800">
                      <Loader2 className="h-4 w-4 animate-spin text-amber-600" />
                      <AlertTitle className="text-xs font-bold">{t('In Review')}</AlertTitle>
                      <AlertDescription className="text-xs font-bold">{t('Diligence agent scanning documents. Estimated cycle: 24h.')}</AlertDescription>
                  </Alert>
              ) : appUser.kycStatus === 'REJECTED' || appUser.kycStatus === 'failed' ? (
                   <Alert variant="destructive" className="">
                      <XCircle className="h-4 w-4" />
                      <AlertTitle className="text-xs font-bold">{t('Rejected')}</AlertTitle>
                      <AlertDescription className="text-xs font-bold">{kycApp?.adminNotes || t('Verification rejected by compliance.')}</AlertDescription>
                  </Alert>
              ) : (
                  <div className="p-8 border-2 border-dashed border-primary/10 text-center space-y-6">
                    <User className="h-10 w-10 mx-auto text-primary opacity-20" />
                    <p className="text-xs font-bold text-muted-foreground">{t('Identity Submission Required')}</p>
                    <Button onClick={handleKycSubmit} disabled={isSubmitting} className="font-bold text-xs h-11 px-8 shadow-xl shadow-primary/10">
                        {isSubmitting ? <Loader2 className="mr-2 animate-spin h-4 w-4" /> : <Upload className="mr-2 h-4 w-4" />}
                        {t('Authorize Identity Transit')}
                    </Button>
                </div>
              )}
          </div>

          {isProjectOwner && (
            <div className="space-y-4 border-t border-primary/5 pt-8">
                <h3 className="text-xs font-bold flex items-center gap-2 text-primary"><div className="h-1.5 w-1.5 bg-primary" /> {t('Entity KYB')}</h3>
                <p className="text-xs font-bold text-muted-foreground leading-loose">{t('Business verification is mandatory for Project Owners. Identity must be verified before initializing KYB.')}</p>
                {appUser.kycStatus === 'passed' ? (
                    <Button variant="outline" className="font-bold text-xs border-2 border-primary/20 h-11">{t('Initialize Business Diligence')}</Button>
                ) : (
                    <Badge variant="secondary" className="text-xs font-bold h-6 opacity-50">{t('Awaiting Individual Verification')}</Badge>
                )}
            </div>
          )}
      </CardContent>
    </Card>
  )
}

function AccountSettingsPageContent() {
  const t = useT();
  const { user, refreshUser } = useAuth();
  const { toast } = useToast();
  const searchParams = useSearchParams();
  const [isUploading, setIsUploading] = useState(false);
  const [previews, setPreviews] = useState<{ avatar?: string; cover?: string }>({});
  
  const appUser = user as AppUser;
  const role = appUser?.role || 'INVESTOR';
  const defaultTab = searchParams.get('tab') || 'profile';

  const avatarInputRef = useRef<HTMLInputElement>(null);
  const coverInputRef = useRef<HTMLInputElement>(null);

  const profileForm = useForm<ProfileFormValues>({
    resolver: zodResolver(profileFormSchema),
    defaultValues: {
      name: appUser?.name || '',
      bio: (appUser as any).bio || '',
      country: (appUser as any).country || '',
    },
  });

  useEffect(() => {
    if (appUser) {
      profileForm.reset({
        name: appUser.name || '',
        bio: (appUser as any).bio || '',
        country: (appUser as any).country || '',
      });
    }
  }, [appUser, profileForm]);

  async function onProfileSubmit(data: ProfileFormValues) {
    if (!appUser) return;
    try {
      await updateUserProfile({
        name: data.name,
        bio: data.bio,
        country: data.country
      });
      await refreshUser();
      toast({ title: t('Profile saved'), description: t('Your changes have been saved.') });
    } catch (error) {
       toast({ title: t('Could not save'), description: error instanceof Error ? t(error.message) : t('Please try again.'), variant: 'destructive'});
    }
  }

  const handleFileChange = async (event: React.ChangeEvent<HTMLInputElement>, type: 'avatar' | 'cover') => {
    const file = event.target.files?.[0];
    // Lets the same file be chosen again later.
    event.target.value = '';
    if (!file || !appUser) return;

    // Show the picture straight away; it is saved to the account as soon as the upload finishes.
    const preview = URL.createObjectURL(file);
    setPreviews((p) => ({ ...p, [type]: preview }));
    setIsUploading(true);
    try {
        const result = await uploadFile(file, type);

        if (result.success) {
            await updateUserProfile(type === 'avatar' ? { avatarUrl: result.url } : { coverImageUrl: result.url });
            await refreshUser();
            toast({ title: type === 'avatar' ? t('Photo saved') : t('Cover saved'), description: t('Saved to your account automatically.') });
        } else {
            setPreviews((p) => ({ ...p, [type]: undefined }));
            toast({ variant: 'destructive', title: t('Upload failed'), description: result.error ? t(result.error) : undefined });
        }
    } catch (e) {
        setPreviews((p) => ({ ...p, [type]: undefined }));
        toast({ variant: 'destructive', title: t('Upload failed'), description: t('Please try again.') });
    } finally {
        setIsUploading(false);
    }
  };

  if (!appUser) return <div className="flex h-64 items-center justify-center"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>;

  const displayName = appUser.name || appUser.email || '';
  const avatarSrc = previews.avatar || appUser.avatarUrl;
  const coverSrc = previews.cover || appUser.coverImageUrl;

  return (
    <div className="max-w-5xl mx-auto space-y-10">
       <header className="flex flex-col items-stretch bg-card border-2 border-primary/5 shadow-2xl relative overflow-hidden">
          <div className="relative h-48 bg-slate-900 group">
              {coverSrc ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={coverSrc} alt={t('Cover')} className="absolute inset-0 h-full w-full object-cover" />
              ) : (
                  <div aria-hidden className="absolute inset-0 bg-[radial-gradient(circle_at_20%_20%,rgba(217,201,159,0.35),transparent_55%),linear-gradient(135deg,#0b1a2e,#0a3d2a)]" />
              )}
              {isUploading && <div className="absolute inset-0 flex items-center justify-center bg-black/40"><Loader2 className="h-6 w-6 animate-spin text-white" /></div>}
              <Button size="sm" variant="outline" className="absolute top-4 right-4 bg-white/10 text-white border-white/20 font-bold text-xs h-8" onClick={() => coverInputRef.current?.click()} disabled={isUploading}>
                  <Upload className="mr-2 h-3 w-3" /> {t('Change cover')}
              </Button>
              <input ref={coverInputRef} type="file" className="hidden" accept="image/*" onChange={(e) => handleFileChange(e, 'cover')} />
          </div>
          
          <div className="px-10 pb-10 -mt-12 relative z-10 flex flex-col md:flex-row items-end gap-8">
              <div className="relative group">
                  <Avatar className="h-32 w-32 border-4 border-white shadow-2xl">
                    {avatarSrc && <AvatarImage src={avatarSrc} alt={displayName} className="object-cover" />}
                    <AvatarFallback className="bg-secondary text-3xl font-bold">{getInitials(displayName)}</AvatarFallback>
                  </Avatar>
                  <label className="absolute inset-0 bg-black/50 flex items-center justify-center text-white opacity-0 group-hover:opacity-100 cursor-pointer transition-opacity" onClick={() => avatarInputRef.current?.click()}>
                    <Pencil className="h-6 w-6" />
                  </label>
                  <input ref={avatarInputRef} type="file" className="hidden" accept="image/*" onChange={(e) => handleFileChange(e, 'avatar')} />
              </div>
              <div className="flex-1 space-y-2 pb-2">
                  <div className="flex items-center gap-3">
                    <h1 className="text-4xl font-bold">{displayName}</h1>
                    <Badge className="bg-primary text-primary-foreground font-bold text-xs">{role}</Badge>
                  </div>
                  <p className="text-xs font-bold text-muted-foreground">{appUser.email} | ID: {appUser.id.slice(0,12)}</p>
              </div>
          </div>
       </header>

       <Tabs defaultValue={defaultTab} className="w-full">
        <TabsList className="bg-secondary/50 h-14 p-1 border-b border-primary/10 w-full justify-start overflow-x-auto gap-4">
          <TabsTrigger value="profile" className="data-[state=active]:bg-primary data-[state=active]:text-primary-foreground font-bold text-xs h-full px-8">{t('Operational Parameters')}</TabsTrigger>
          <TabsTrigger value="verification" className="data-[state=active]:bg-primary data-[state=active]:text-primary-foreground font-bold text-xs h-full px-8">{t('Compliance')}</TabsTrigger>
          <TabsTrigger value="payouts" className="data-[state=active]:bg-primary data-[state=active]:text-primary-foreground font-bold text-xs h-full px-8">{t('Payouts')}</TabsTrigger>
          <TabsTrigger value="notifications" className="data-[state=active]:bg-primary data-[state=active]:text-primary-foreground font-bold text-xs h-full px-8">{t('Notifications')}</TabsTrigger>
          <TabsTrigger value="security" className="data-[state=active]:bg-primary data-[state=active]:text-primary-foreground font-bold text-xs h-full px-8">{t('Security')}</TabsTrigger>
        </TabsList>
        
        <TabsContent value="profile" className="mt-10">
            <Card className="border-primary/5 shadow-xl bg-card"><CardHeader className="bg-secondary/5 border-b"><CardTitle className="text-xs font-bold">{t('Profile')}</CardTitle></CardHeader>
                <CardContent className="p-10 pt-8">
                <Form {...profileForm}>
                    <form onSubmit={profileForm.handleSubmit(onProfileSubmit)} className="space-y-10 max-w-2xl">
                    <FormField control={profileForm.control} name="name" render={({ field }) => (<FormItem><FormLabel className="text-xs font-bold opacity-60">{t('Full Legal Name')}</FormLabel><FormControl><Input {...field} className="h-12 font-bold border-2" /></FormControl><FormMessage /></FormItem>)} />
                    <FormField
                        control={profileForm.control}
                        name="country"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel className="text-xs font-bold opacity-60">{t('Jurisdiction')}</FormLabel>
                            <Select onValueChange={field.onChange} defaultValue={field.value}>
                              <FormControl><SelectTrigger className="h-12 font-bold border-2"><SelectValue placeholder={t('Select Jurisdiction')} /></SelectTrigger></FormControl>
                              <SelectContent>{countries.map((c) => (<SelectItem key={c} value={c}>{c}</SelectItem>))}</SelectContent>
                            </Select>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                    <div>
                      <p className="text-xs font-bold opacity-60">{t('Currency')}</p>
                      <CurrencyPicker className="mt-2" />
                      <p className="mt-2 text-xs opacity-60">{t('All investments are shown and recorded in US dollars. Your currency is shown alongside as an approximate equivalent, and card payments can be charged in it where supported.')}</p>
                    </div>
                    <FormField control={profileForm.control} name="bio" render={({ field }) => (<FormItem><FormLabel className="text-xs font-bold opacity-60">{t('Professional Brief')}</FormLabel><FormControl><Textarea maxLength={2000} className="border-2 min-h-[120px]" {...field} /></FormControl><p className="text-xs text-muted-foreground">{t('Founders: this is your founder profile. It fills in automatically when you start a raise.')}</p><FormMessage /></FormItem>)} />
                    <Button type="submit" className="font-bold text-xs h-12 px-10 shadow-xl shadow-primary/20">{t('Sync Memory')}</Button>
                    </form>
                </Form>
                </CardContent>
            </Card>
        </TabsContent>
        
        <TabsContent value="verification" className="mt-10">
            <VerificationTab />
        </TabsContent>
        
        <TabsContent value="security" className="mt-10">
            <div className="lux panel p-6">
                <TwoStepSettings />
            </div>
        </TabsContent>

        <TabsContent value="notifications" className="mt-10">
            <div className="lux panel p-6">
                <NotificationPreferences />
            </div>
        </TabsContent>

        <TabsContent value="payouts" className="mt-10">
            {role === 'PROJECT_OWNER' || role === 'INVESTOR' ? (
                <div className="lux space-y-6 bg-transparent">
                    <StripeOnboard user={appUser} />
                    <BankLinkCard />
                </div>
            ) : (
                <Card className="border-primary/5 shadow-xl bg-card">
                    <CardHeader className="bg-secondary/5 border-b"><CardTitle className="text-xs font-bold">{t('Bank Calibration')}</CardTitle></CardHeader>
                    <CardContent className="p-10 text-center space-y-6">
                        <Landmark className="h-12 w-12 mx-auto text-primary opacity-20" />
                        <p className="text-sm font-bold max-w-sm mx-auto">{t('Bank synchronization is only required for capital disbursement cycles.')}</p>
                        <Badge variant="outline" className="font-bold text-xs h-6 border-primary/20">{t('INVESTOR ACCOUNT')}</Badge>
                    </CardContent>
                </Card>
            )}
        </TabsContent>
      </Tabs>
    </div>
  );
}


export default function AccountSettingsPage() {
  return (
    <Suspense>
      <AccountSettingsPageContent />
    </Suspense>
  );
}
