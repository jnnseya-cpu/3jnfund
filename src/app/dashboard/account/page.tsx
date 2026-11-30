
// src/app/dashboard/account/page.tsx
'use client';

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
import { useAuth, useStorage } from '@/firebase';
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
import type { User as AppUser, KycApplication } from '@/lib/types';
import { updateUserProfile, submitKycApplication, getMyKycApplication } from '@/lib/api-frontend-services';
import { getPlaceholderImage } from '@/lib/assets/placeholder-images';
import { useSearchParams } from 'next/navigation';
import { StoragePaths, uploadFile } from '@/lib/storage-service';
import Image from 'next/image';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';

const profileFormSchema = z.object({
  name: z.string().min(2, "Name must be at least 2 characters."),
  bio: z.string().max(160).optional(),
  country: z.string().optional(),
});

type ProfileFormValues = z.infer<typeof profileFormSchema>;

function VerificationTab() {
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
  
  const handleKycSubmit = async () => {
    setIsSubmitting(true);
    try {
      await submitKycApplication({
          firstName: appUser.name.split(' ')[0] || 'Sovereign',
          lastName: appUser.name.split(' ')[1] || 'Node',
          documentFrontUrl: 'https://picsum.photos/seed/id_front/600/400',
          selfieUrl: 'https://picsum.photos/seed/selfie/600/400',
      });
      await refreshUser();
      toast({ title: 'KYC Node Submitted', description: 'Institutional review queue initialized.' });
      const data = await getMyKycApplication();
      setKycApp(data);
    } catch (error) {
       toast({ title: 'Submission Fault', description: 'Verification ingestion failed.', variant: 'destructive'});
    } finally {
        setIsSubmitting(false);
    }
  }

  if (loadingApp) return <div className="flex h-64 items-center justify-center"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>;

  return (
    <Card className="rounded-none border-primary/10 shadow-xl">
      <CardHeader className="bg-secondary/10 border-b">
          <CardTitle className="text-sm font-black uppercase tracking-[0.2em]">Sovereign Verification Node</CardTitle>
          <CardDescription className="text-[10px] font-bold uppercase opacity-60">Authorize your identity to enable global capital transit.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-12 pt-8">
          <div className="space-y-4">
              <h3 className="text-xs font-black uppercase tracking-[0.3em] flex items-center gap-2 text-primary"><div className="h-1.5 w-1.5 bg-primary" /> Individual KYC</h3>
              
              {appUser.kycStatus === 'passed' ? (
                  <Alert className="bg-green-50 border-green-200 text-green-800 rounded-none">
                      <CheckCircle2 className="h-4 w-4 text-green-600" />
                      <AlertTitle className="text-[10px] font-black uppercase">Verified</AlertTitle>
                      <AlertDescription className="text-xs font-bold uppercase">Institutional node active. Capital transit enabled.</AlertDescription>
                  </Alert>
              ) : appUser.kycStatus === 'SUBMITTED' || appUser.kycStatus === 'pending' ? (
                  <Alert className="bg-amber-50 border-amber-200 text-amber-800 rounded-none">
                      <Loader2 className="h-4 w-4 animate-spin text-amber-600" />
                      <AlertTitle className="text-[10px] font-black uppercase">In Review</AlertTitle>
                      <AlertDescription className="text-xs font-bold uppercase">Diligence agent scanning documents. Estimated cycle: 24h.</AlertDescription>
                  </Alert>
              ) : appUser.kycStatus === 'REJECTED' || appUser.kycStatus === 'failed' ? (
                   <Alert variant="destructive" className="rounded-none">
                      <XCircle className="h-4 w-4" />
                      <AlertTitle className="text-[10px] font-black uppercase">Rejected</AlertTitle>
                      <AlertDescription className="text-xs font-bold uppercase">{kycApp?.adminNotes || 'Verification node rejected by compliance.'}</AlertDescription>
                  </Alert>
              ) : (
                  <div className="p-8 border-2 border-dashed border-primary/10 text-center space-y-6">
                    <User className="h-10 w-10 mx-auto text-primary opacity-20" />
                    <p className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">Identity Ingestion Required</p>
                    <Button onClick={handleKycSubmit} disabled={isSubmitting} className="rounded-none font-black text-[10px] uppercase h-11 px-8 shadow-xl shadow-primary/10">
                        {isSubmitting ? <Loader2 className="mr-2 animate-spin h-4 w-4" /> : <Upload className="mr-2 h-4 w-4" />}
                        Authorize Identity Transit
                    </Button>
                </div>
              )}
          </div>

          {isProjectOwner && (
            <div className="space-y-4 border-t border-primary/5 pt-8">
                <h3 className="text-xs font-black uppercase tracking-[0.3em] flex items-center gap-2 text-primary"><div className="h-1.5 w-1.5 bg-primary" /> Entity KYB</h3>
                <p className="text-[10px] font-bold uppercase text-muted-foreground leading-loose">Business verification is mandatory for Project Owners. Identity node must be verified before initializing KYB.</p>
                {appUser.kycStatus === 'passed' ? (
                    <Button variant="outline" className="rounded-none font-black text-[10px] uppercase border-2 border-primary/20 h-11">Initialize Business Diligence</Button>
                ) : (
                    <Badge variant="secondary" className="rounded-none text-[8px] font-black uppercase tracking-widest h-6 opacity-50">Awaiting Individual Verification</Badge>
                )}
            </div>
          )}
      </CardContent>
    </Card>
  )
}

export default function AccountSettingsPage() {
  const { user, refreshUser } = useAuth();
  const storage = useStorage();
  const { toast } = useToast();
  const searchParams = useSearchParams();
  const [isUploading, setIsUploading] = useState(false);
  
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
      toast({ title: 'Operational State Synced', description: 'User memory updated.' });
    } catch (error) {
       toast({ title: 'Sync Fault', description: 'Institutional memory update failed.', variant: 'destructive'});
    }
  }

  const handleFileChange = async (event: React.ChangeEvent<HTMLInputElement>, type: 'avatar' | 'cover') => {
    const file = event.target.files?.[0];
    if (!file || !appUser) return;

    setIsUploading(true);
    try {
        const path = type === 'avatar' ? StoragePaths.avatar(appUser.id) : StoragePaths.cover(appUser.id);
        const result = await uploadFile(storage, path, file);

        if (result.success) {
            await updateUserProfile(type === 'avatar' ? { avatarUrl: result.url } : { coverUrl: result.url });
            await refreshUser();
            toast({ title: 'Binary Node Synced', description: `${type === 'avatar' ? 'Avatar' : 'Cover'} updated successfully.` });
        } else {
            toast({ variant: 'destructive', title: 'Transit Fault', description: result.error });
        }
    } catch (e) {
        toast({ variant: 'destructive', title: 'System Error', description: 'Fatal storage exception.' });
    } finally {
        setIsUploading(false);
    }
  };

  if (!appUser) return <div className="flex h-64 items-center justify-center"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>;

  const displayName = appUser.name || appUser.email || 'Sovereign Node';
  const avatarImage = getPlaceholderImage(appUser.avatarHint || 'user-avatar-4');
  const coverImage = getPlaceholderImage('fallback');

  return (
    <div className="max-w-5xl mx-auto space-y-10">
       <header className="flex flex-col items-stretch bg-white border-2 border-primary/5 shadow-2xl relative overflow-hidden">
          <div className="relative h-48 bg-slate-900 group">
              <Image src={(appUser as any).coverUrl || coverImage.imageUrl} alt="Cover" fill className="object-cover opacity-50 transition-opacity group-hover:opacity-60" />
              <Button size="sm" variant="outline" className="absolute top-4 right-4 rounded-none bg-white/10 text-white border-white/20 font-black text-[9px] uppercase tracking-widest h-8" onClick={() => coverInputRef.current?.click()} disabled={isUploading}>
                  <Upload className="mr-2 h-3 w-3" /> Edit Interface Cover
              </Button>
              <input ref={coverInputRef} type="file" className="hidden" accept="image/*" onChange={(e) => handleFileChange(e, 'cover')} />
          </div>
          
          <div className="px-10 pb-10 -mt-12 relative z-10 flex flex-col md:flex-row items-end gap-8">
              <div className="relative group">
                  <Avatar className="h-32 w-32 rounded-none border-4 border-white shadow-2xl">
                    <AvatarImage src={(appUser as any).avatarUrl || avatarImage.imageUrl} alt={displayName} className="object-cover" />
                    <AvatarFallback className="rounded-none bg-secondary text-3xl font-black">{getInitials(displayName)}</AvatarFallback>
                  </Avatar>
                  <label className="absolute inset-0 bg-black/50 flex items-center justify-center text-white opacity-0 group-hover:opacity-100 cursor-pointer transition-opacity" onClick={() => avatarInputRef.current?.click()}>
                    <Pencil className="h-6 w-6" />
                  </label>
                  <input ref={avatarInputRef} type="file" className="hidden" accept="image/*" onChange={(e) => handleFileChange(e, 'avatar')} />
              </div>
              <div className="flex-1 space-y-2 pb-2">
                  <div className="flex items-center gap-3">
                    <h1 className="text-4xl font-black uppercase tracking-tighter">{displayName}</h1>
                    <Badge className="rounded-none bg-primary text-white font-black text-[10px] uppercase tracking-widest">{role}</Badge>
                  </div>
                  <p className="text-xs font-bold text-muted-foreground uppercase tracking-widest">{appUser.email} | ID: {appUser.id.slice(0,12)}</p>
              </div>
          </div>
       </header>

       <Tabs defaultValue={defaultTab} className="w-full">
        <TabsList className="bg-secondary/50 h-14 p-1 rounded-none border-b border-primary/10 w-full justify-start overflow-x-auto gap-4">
          <TabsTrigger value="profile" className="rounded-none data-[state=active]:bg-primary data-[state=active]:text-white font-black text-[10px] uppercase tracking-widest h-full px-8">Operational Parameters</TabsTrigger>
          <TabsTrigger value="verification" className="rounded-none data-[state=active]:bg-primary data-[state=active]:text-white font-black text-[10px] uppercase tracking-widest h-full px-8">Compliance Node</TabsTrigger>
          <TabsTrigger value="payouts" className="rounded-none data-[state=active]:bg-primary data-[state=active]:text-white font-black text-[10px] uppercase tracking-widest h-full px-8">Capital Transit</TabsTrigger>
        </TabsList>
        
        <TabsContent value="profile" className="mt-10">
            <Card className="rounded-none border-primary/5 shadow-xl bg-white"><CardHeader className="bg-secondary/5 border-b"><CardTitle className="text-xs font-black uppercase tracking-[0.2em]">Institutional Profile</CardTitle></CardHeader>
                <CardContent className="p-10 pt-8">
                <Form {...profileForm}>
                    <form onSubmit={profileForm.handleSubmit(onProfileSubmit)} className="space-y-10 max-w-2xl">
                    <FormField control={profileForm.control} name="name" render={({ field }) => (<FormItem><FormLabel className="text-[10px] font-black uppercase opacity-60">Full Legal Name</FormLabel><FormControl><Input {...field} className="rounded-none h-12 font-bold border-2" /></FormControl><FormMessage /></FormItem>)} />
                    <FormField
                        control={profileForm.control}
                        name="country"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel className="text-[10px] font-black uppercase opacity-60">Jurisdiction</FormLabel>
                            <Select onValueChange={field.onChange} defaultValue={field.value}>
                              <FormControl><SelectTrigger className="rounded-none h-12 font-bold border-2"><SelectValue placeholder="Select Jurisdiction" /></SelectTrigger></FormControl>
                              <SelectContent>{countries.map((c) => (<SelectItem key={c} value={c}>{c}</SelectItem>))}</SelectContent>
                            </Select>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                    <FormField control={profileForm.control} name="bio" render={({ field }) => (<FormItem><FormLabel className="text-[10px] font-black uppercase opacity-60">Professional Brief</FormLabel><FormControl><Textarea className="rounded-none border-2 min-h-[120px]" {...field} /></FormControl><FormMessage /></FormItem>)} />
                    <Button type="submit" className="rounded-none font-black text-xs uppercase tracking-widest h-12 px-10 shadow-xl shadow-primary/20">Sync Memory Node</Button>
                    </form>
                </Form>
                </CardContent>
            </Card>
        </TabsContent>
        
        <TabsContent value="verification" className="mt-10">
            <VerificationTab />
        </TabsContent>
        
        <TabsContent value="payouts" className="mt-10">
            {role === 'PROJECT_OWNER' ? (
                <StripeOnboard user={appUser} />
            ) : (
                <Card className="rounded-none border-primary/5 shadow-xl bg-white">
                    <CardHeader className="bg-secondary/5 border-b"><CardTitle className="text-xs font-black uppercase tracking-[0.2em]">Bank Node Calibration</CardTitle></CardHeader>
                    <CardContent className="p-10 text-center space-y-6">
                        <Landmark className="h-12 w-12 mx-auto text-primary opacity-20" />
                        <p className="text-sm font-bold uppercase tracking-tight max-w-sm mx-auto">Bank node synchronization is only required for capital disbursement cycles.</p>
                        <Badge variant="outline" className="rounded-none font-black text-[9px] uppercase h-6 tracking-[0.2em] border-primary/20">INVESTOR PROTOCOL ACTIVE</Badge>
                    </CardContent>
                </Card>
            )}
        </TabsContent>
      </Tabs>
    </div>
  );
}
