
'use client';

import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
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
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { useAuth, useUser } from '@/firebase';
import Image from 'next/image';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { getInitials } from '@/lib/utils';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { Landmark, Upload, Pencil, FileText, X, MapPin, Loader2, CheckCircle, AlertTriangle, XCircle, Briefcase, TrendingUp, Lightbulb, Shield, User, Wallet, Info } from 'lucide-react';
import React, { useRef, useState, useEffect } from 'react';
import { useToast } from '@/hooks/use-toast';
import { countries } from '@/lib/countries';
import { MultiSelect } from '@/components/ui/multi-select';
import { projectCategories } from '@/lib/data';
import { Checkbox } from '@/components/ui/checkbox';
import { Alert, AlertTitle, AlertDescription } from '@/components/ui/alert';
import { StripeOnboard } from '@/components/stripe-onboard';
import type { User as AppUser } from '@/lib/types';
import { updateUserProfile } from '@/lib/api-frontend-services';
import { getPlaceholderImage } from '@/lib/assets/placeholder-images';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';


const profileFormSchema = z.object({
  name: z.string().min(2, "Name must be at least 2 characters."),
  email: z.string().email(),
  bio: z.string().max(160).optional(),
  country: z.string().optional(),
});

const payoutFormSchema = z.object({
    bankName: z.string().min(2, "Bank name is required."),
    accountHolderName: z.string().min(2, "Account holder name is required."),
    accountNumber: z.string().min(5, "A valid account number is required."),
    swiftCode: z.string().min(8, "A valid SWIFT/BIC code is required."),
});

const securityFormSchema = z.object({
    twoFactorEnabled: z.boolean(),
});

const settingsFormSchema = z.object({
  language: z.string(),
  timezone: z.string(),
  emailNotifications: z.boolean(),
});

type ProfileFormValues = z.infer<typeof profileFormSchema>;
type PayoutFormValues = z.infer<typeof payoutFormSchema>;
type SecurityFormValues = z.infer<typeof securityFormSchema>;
type SettingsFormValues = z.infer<typeof settingsFormSchema>;

function VerificationTab() {
  const { user, refreshUser } = useAuth();
  const { toast } = useToast();
  const appUser = user as AppUser;
  const isProjectOwner = appUser?.role === 'ProjectOwner';
  
  const handleKycSubmit = async (data: any) => {
    if (!user) return;
    try {
      await updateUserProfile({ ...data, kycStatus: 'pending' });
      await refreshUser();
      toast({ title: 'KYC Information Submitted', description: 'Your documents are now under review.' });
    } catch (error) {
       toast({ title: 'Update Failed', description: 'Could not save KYC profile.', variant: 'destructive'});
    }
  }

  const handleInvestorProfileSubmit = async (data: any) => {
    if (!user) return;
    try {
      await updateUserProfile(data);
      await refreshUser();
      toast({ title: 'Investor Profile Saved', description: 'Your investment preferences have been updated.' });
    } catch (error) {
      toast({ title: 'Update Failed', description: 'Could not save investor profile.', variant: 'destructive'});
    }
  }

  return (
    <Card>
      <CardHeader>
          <CardTitle>Verification Center</CardTitle>
          <CardDescription>Complete your identity and profile verification to unlock all platform features.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-8">
          <PersonalDataForm userType={isProjectOwner ? 'owner' : 'investor'} onSubmit={handleKycSubmit} />
          {!isProjectOwner && <InvestorProfileForm user={appUser} onSubmit={handleInvestorProfileSubmit} />}
          {isProjectOwner && <BusinessProfileForm onSubmit={handleKycSubmit} />}
      </CardContent>
    </Card>
  )
}

function PersonalDataForm({ userType = "owner", onSubmit }: { userType: 'owner' | 'investor', onSubmit: (data: any) => void }) {
  const { user, refreshUser } = useAuth();
  const [loading, setLoading] = useState(false);
  const appUser = user as AppUser;

  const handleSimulateSubmit = async () => {
    setLoading(true);
    await onSubmit({ kycStatus: 'pending' });
    // This is important to re-fetch the user profile from the backend
    await refreshUser(); 
    setLoading(false);
  }

  const getStatusContent = () => {
    switch (appUser.kycStatus) {
      case 'passed':
        return <Alert variant="default" className="bg-green-50 border-green-200 text-green-800 dark:bg-green-900/20 dark:border-green-700 dark:text-green-300"><CheckCircle className="h-4 w-4 text-green-600" /><AlertTitle>Verified</AlertTitle><AlertDescription>Your identity has been successfully verified.</AlertDescription></Alert>;
      case 'pending':
        return <Alert variant="default" className="bg-yellow-50 border-yellow-200 text-yellow-800 dark:bg-yellow-900/20 dark:border-yellow-700 dark:text-yellow-300"><Loader2 className="h-4 w-4 animate-spin text-yellow-600" /><AlertTitle>In Review</AlertTitle><AlertDescription>Your documents are under review. This usually takes 1-2 business days.</AlertDescription></Alert>;
      case 'failed':
        return <Alert variant="destructive"><XCircle className="h-4 w-4" /><AlertTitle>Verification Failed</AlertTitle><AlertDescription>Please check your email for more details or contact support.</AlertDescription></Alert>;
      default:
        return (
            <>
                <p className="text-sm text-muted-foreground">To invest or create projects, you need to complete identity verification.</p>
                <Button onClick={handleSimulateSubmit} disabled={loading}>
                    {loading && <Loader2 className="h-4 w-4 animate-spin mr-2" />}
                    Start Identity Verification
                </Button>
            </>
        )
    }
  }

  return (
    <Card>
      <CardHeader>
        <h2 className="text-xl font-semibold flex items-center gap-2">
          <User size={20} /> Identity Verification (KYC)
        </h2>
      </CardHeader>
      <CardContent className="space-y-4">
        {getStatusContent()}
      </CardContent>
    </Card>
  );
}

const investorProfileSchema = z.object({
  risk_tolerance: z.enum(['low', 'medium', 'high']).optional(),
  min_investment: z.coerce.number().optional(),
  max_investment: z.coerce.number().optional(),
  preferred_categories: z.array(z.string()).optional(),
  preferred_countries: z.array(z.string()).optional(),
  preferred_investment_types: z.array(z.enum(['Equity', 'Royalty'])).optional(),
  ai_recommendation_opt_in: z.boolean().default(true).optional(),
});

function InvestorProfileForm({ onSubmit, user }: { onSubmit: (data: any) => void, user: AppUser | null }) {
    const form = useForm<z.infer<typeof investorProfileSchema>>({
      resolver: zodResolver(investorProfileSchema),
      defaultValues: {
        risk_tolerance: user?.risk_tolerance || 'medium',
        min_investment: user?.min_investment || undefined,
        max_investment: user?.max_investment || undefined,
        preferred_categories: user?.preferred_categories || [],
        preferred_countries: user?.preferred_countries || [],
        preferred_investment_types: user?.preferred_investment_types || [],
        ai_recommendation_opt_in: user?.ai_recommendation_opt_in ?? true,
      }
    });

    const categoryOptions = projectCategories.map(cat => ({ label: cat, value: cat }));
    const countryOptions = countries.map(c => ({ label: c, value: c }));

    return (
        <div className="space-y-6">
            <Card>
                <CardHeader>
                    <h2 className="text-xl font-semibold flex items-center gap-2">
                        <Wallet size={20} /> Investment Profile
                    </h2>
                    <p className="text-gray-500 text-sm">Help us tailor project recommendations to your preferences.</p>
                </CardHeader>
                <CardContent>
                  <Form {...form}>
                    <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
                      <div className="grid md:grid-cols-2 gap-6">
                        <FormField control={form.control} name="risk_tolerance" render={({ field }) => (
                          <FormItem>
                            <FormLabel>Risk Tolerance</FormLabel>
                            <Select onValueChange={field.onChange} defaultValue={field.value}>
                              <FormControl><SelectTrigger><SelectValue placeholder="Select your risk appetite" /></SelectTrigger></FormControl>
                              <SelectContent>
                                <SelectItem value="low">Low</SelectItem>
                                <SelectItem value="medium">Medium</SelectItem>
                                <SelectItem value="high">High</SelectItem>
                              </SelectContent>
                            </Select>
                          </FormItem>
                        )} />
                         <FormField control={form.control} name="preferred_investment_types" render={({ field }) => (
                            <FormItem>
                              <FormLabel>Preferred Funding Types</FormLabel>
                               <MultiSelect
                                options={[{label: 'Equity', value: 'Equity'}, {label: 'Royalty', value: 'Royalty'}]}
                                selected={field.value || []}
                                onChange={field.onChange}
                                placeholder="Select funding types..."
                                className="w-full"
                              />
                            </FormItem>
                        )} />
                      </div>

                       <div className="grid md:grid-cols-2 gap-6">
                          <FormField control={form.control} name="min_investment" render={({ field }) => (
                            <FormItem>
                              <FormLabel>Minimum Investment</FormLabel>
                              <FormControl><Input type="number" placeholder="e.g., 500" {...field} value={field.value ?? ''} /></FormControl>
                            </FormItem>
                          )} />
                           <FormField control={form.control} name="max_investment" render={({ field }) => (
                            <FormItem>
                              <FormLabel>Maximum Investment</FormLabel>
                              <FormControl><Input type="number" placeholder="e.g., 10000" {...field} value={field.value ?? ''} /></FormControl>
                            </FormItem>
                          )} />
                       </div>

                      <div>
                          <FormField control={form.control} name="preferred_categories" render={({ field }) => (
                              <FormItem>
                                <FormLabel>Preferred Categories</FormLabel>
                                <MultiSelect
                                  options={categoryOptions}
                                  selected={field.value || []}
                                  onChange={field.onChange}
                                  placeholder="Select your preferred categories..."
                                  className="w-full"
                                />
                              </FormItem>
                          )} />
                      </div>

                       <div>
                          <FormField control={form.control} name="preferred_countries" render={({ field }) => (
                              <FormItem>
                                <FormLabel>Preferred Countries</FormLabel>
                                <MultiSelect
                                  options={countryOptions}
                                  selected={field.value || []}
                                  onChange={field.onChange}
                                  placeholder="Select countries you are interested in..."
                                  className="w-full"
                                />
                              </FormItem>
                          )} />
                      </div>

                       <FormField control={form.control} name="ai_recommendation_opt_in" render={({ field }) => (
                          <FormItem className="flex flex-row items-center justify-between rounded-lg border p-4">
                            <div className="space-y-0.5">
                              <FormLabel className="text-base">AI Project Recommendations</FormLabel>
                              <FormDescription>
                                Receive email and dashboard notifications for new projects that match your profile.
                              </FormDescription>
                            </div>
                            <FormControl>
                              <Switch
                                checked={field.value}
                                onCheckedChange={field.onChange}
                              />
                            </FormControl>
                          </FormItem>
                        )} />

                       <div className="text-right">
                          <Button type="submit">Save Investor Profile</Button>
                      </div>
                    </form>
                  </Form>
                </CardContent>
            </Card>
        </div>
    );
}

function BusinessProfileForm({ onSubmit }: { onSubmit: (data: any) => void }) {
  const { user } = useAuth();
  const appUser = user as AppUser;

  const handleSimulateSubmit = async () => {
    await onSubmit({ kybStatus: 'pending' });
  }

  const getStatusContent = () => {
      // Assuming a similar status field for KYB exists or will be added
      const kybStatus = (appUser as any).kybStatus || 'not_started'; 

      switch (kybStatus) {
        case 'passed':
          return <Alert variant="default" className="bg-green-50 border-green-200 text-green-800 dark:bg-green-900/20 dark:border-green-700 dark:text-green-300"><CheckCircle className="h-4 w-4 text-green-600" /><AlertTitle>Verified</AlertTitle><AlertDescription>Your business has been successfully verified.</AlertDescription></Alert>;
        case 'pending':
          return <Alert variant="default" className="bg-yellow-50 border-yellow-200 text-yellow-800 dark:bg-yellow-900/20 dark:border-yellow-700 dark:text-yellow-300"><Loader2 className="h-4 w-4 animate-spin text-yellow-600" /><AlertTitle>In Review</AlertTitle><AlertDescription>Your business documents are under review.</AlertDescription></Alert>;
        case 'failed':
          return <Alert variant="destructive"><XCircle className="h-4 w-4" /><AlertTitle>Verification Failed</AlertTitle><AlertDescription>Please contact support for more information.</AlertDescription></Alert>;
        default:
          return (
              <>
                  <p className="text-sm text-muted-foreground mb-4">Business verification is required for all Project Owners to ensure compliance and security for investors. Please be prepared to provide company registration documents, proof of address, and details of beneficial owners.</p>
                  <Button onClick={handleSimulateSubmit}>Start Business Verification</Button>
              </>
          )
      }
  }


  return (
    <div className="space-y-6 mt-6">
      <Card>
        <CardHeader>
          <CardTitle>Business Profile (KYB)</CardTitle>
          <CardDescription>
            Provide details about your legal entity to complete verification.
          </CardDescription>
        </CardHeader>
        <CardContent>
            {getStatusContent()}
        </CardContent>
      </Card>
    </div>
  );
}


export default function AccountSettingsPage() {
  const { user, refreshUser } = useAuth();
  const { toast } = useToast();
  const searchParams = useSearchParams();
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null);
  const [coverPreview, setCoverPreview] = useState<string | null>(null);
  const avatarInputRef = useRef<HTMLInputElement>(null);
  const coverInputRef = useRef<HTMLInputElement>(null);
  
  const appUser = user as AppUser;
  const role = appUser?.role || 'Investor';
  const defaultTab = searchParams.get('tab') || 'profile';

  const profileForm = useForm<ProfileFormValues>({
    resolver: zodResolver(profileFormSchema),
    defaultValues: {
      name: appUser?.name || '',
      email: appUser?.email || '',
      bio: appUser?.bio || '',
      country: appUser?.country || '',
    },
  });

  useEffect(() => {
    if (appUser) {
      profileForm.reset({
        name: appUser.name || '',
        email: appUser.email || '',
        bio: appUser.bio || '',
        country: appUser.country || '',
      });
      setAvatarPreview(appUser.avatarUrl || null);
      setCoverPreview(appUser.coverImageUrl || null);
    }
  }, [appUser, profileForm]);

  const payoutForm = useForm<PayoutFormValues>({ resolver: zodResolver(payoutFormSchema), defaultValues: { bankName: '', accountHolderName: '', accountNumber: '', swiftCode: '' } });
  const securityForm = useForm<SecurityFormValues>({ resolver: zodResolver(securityFormSchema), defaultValues: { twoFactorEnabled: false } });
  const settingsForm = useForm<SettingsFormValues>({ resolver: zodResolver(settingsFormSchema), defaultValues: { language: 'en', timezone: 'gmt-5', emailNotifications: true } });

  const isProjectOwner = role === 'ProjectOwner';

  async function onProfileSubmit(data: ProfileFormValues) {
    if (!appUser) return;
    try {
      await updateUserProfile({
        name: data.name,
        bio: data.bio,
        country: data.country
      });
      await refreshUser();
      toast({ title: 'Profile Updated', description: 'Your profile has been saved.' });
    } catch (error) {
       toast({ title: 'Update Failed', description: 'Could not save profile changes.', variant: 'destructive'});
    }
  }

  function onSettingsSubmit(data: SettingsFormValues) { toast({ title: 'Settings Updated', description: 'Your settings have been saved.' }); }
  function onPayoutSubmit(data: PayoutFormValues) { toast({ title: 'Payout Details Updated', description: 'Your payout information has been saved.' }); }
  function onSecuritySubmit(data: SecurityFormValues) { toast({ title: 'Security Settings Updated', description: `Two-Factor Authentication has been ${data.twoFactorEnabled ? 'enabled' : 'disabled'}.` }); }
  
  function onDeleteAccount() { console.log('Account deletion initiated.'); }

  const handleAvatarChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      const url = URL.createObjectURL(file);
      setAvatarPreview(url);
      await updateUserProfile({ avatarUrl: url, avatarHint: 'person profile' });
      await refreshUser();
      toast({ title: 'Avatar Updated' });
    }
  };

  const handleCoverChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      const url = URL.createObjectURL(file);
      setCoverPreview(url);
      await updateUserProfile({ coverImageUrl: url, coverImageHint: 'abstract background' });
      await refreshUser();
      toast({ title: 'Cover Image Updated' });
    }
  };

  if (!appUser) return <Loader2 className="h-8 w-8 animate-spin mx-auto my-12" />;

  const displayName = appUser.name || appUser.email || 'User';
  
  const coverImage = getPlaceholderImage(appUser.coverImageHint || 'fallback');
  const avatarImage = getPlaceholderImage(appUser.avatarHint || 'user-avatar-4');


  return (
    <div className="space-y-6">
      <div className="relative h-48 w-full rounded-lg bg-card group">
         <Image src={coverPreview || coverImage.imageUrl} alt="Cover image" fill className="object-cover rounded-lg" data-ai-hint={coverImage.imageHint}/>
        <div className="absolute inset-0 bg-black/30 rounded-lg"></div>
        <div className="absolute bottom-4 left-4 flex items-end gap-4">
          <div className="relative">
            <Avatar className="h-24 w-24 border-4 border-background">
              <AvatarImage src={avatarPreview || avatarImage.imageUrl} alt={displayName} data-ai-hint={avatarImage.imageHint} />
              <AvatarFallback className="text-3xl">{getInitials(displayName)}</AvatarFallback>
            </Avatar>
            <label htmlFor="avatar-upload" className="absolute inset-0 bg-black/50 flex items-center justify-center text-white opacity-0 group-hover:opacity-100 rounded-full cursor-pointer transition-opacity" onClick={() => avatarInputRef.current?.click()}>
              <Pencil className="h-6 w-6" />
            </label>
            <input ref={avatarInputRef} id="avatar-upload" type="file" accept="image/*" className="hidden" onChange={handleAvatarChange} />
          </div>
           <div className="pb-2">
              <h1 className="text-2xl font-bold text-white [text-shadow:0_1px_3px_rgb(0_0_0_/_0.4)]">{displayName}</h1>
              <p className="text-sm text-gray-200 [text-shadow:0_1px_2px_rgb(0_0_0_/_0.5)]">{appUser.email}</p>
          </div>
        </div>
         <Button size="sm" variant="outline" className="absolute top-4 right-4 bg-background/70 hover:bg-background" onClick={() => coverInputRef.current?.click()}>
            <Upload className="mr-2 h-4 w-4" />Edit Cover
          </Button>
          <input ref={coverInputRef} id="cover-upload" type="file" accept="image/*" className="hidden" onChange={handleCoverChange} />
      </div>

       <Tabs defaultValue={defaultTab}>
        <TabsList>
          <TabsTrigger value="profile">Profile</TabsTrigger>
          <TabsTrigger value="verification">Verification</TabsTrigger>
          <TabsTrigger value="payouts">Payouts</TabsTrigger>
          <TabsTrigger value="security">Security</TabsTrigger>
          <TabsTrigger value="settings">Settings</TabsTrigger>
          <TabsTrigger value="delete_account">Delete Account</TabsTrigger>
        </TabsList>
        <TabsContent value="profile">
            <Card><CardHeader><CardTitle>Public Profile</CardTitle><CardDescription>This is how others will see you on the site.</CardDescription></CardHeader>
                <CardContent>
                <Form {...profileForm}>
                    <form onSubmit={profileForm.handleSubmit(onProfileSubmit)} className="space-y-8">
                    <FormField control={profileForm.control} name="name" render={({ field }) => (<FormItem><FormLabel>Name</FormLabel><FormControl><Input placeholder="Your name" {...field} /></FormControl><FormMessage /></FormItem>)} />
                    <FormField control={profileForm.control} name="email" render={({ field }) => (<FormItem><FormLabel>Email</FormLabel><FormControl><Input placeholder="Your email" {...field} disabled /></FormControl><p className="text-sm text-muted-foreground">You can't change your email address.</p><FormMessage /></FormItem>)} />
                     <FormField
                        control={profileForm.control}
                        name="country"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>Country of Residence</FormLabel>
                            <Select onValueChange={field.onChange} defaultValue={field.value}>
                              <FormControl>
                                <SelectTrigger>
                                  <SelectValue placeholder="Select your country" />
                                </SelectTrigger>
                              </FormControl>
                              <SelectContent>
                                {countries.map((country) => (
                                  <SelectItem key={country} value={country}>
                                    {country}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                             <FormDescription>
                                This determines which payout methods are available to you.
                            </FormDescription>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                    <FormField control={profileForm.control} name="bio" render={({ field }) => (<FormItem><FormLabel>Bio</FormLabel><FormControl><Textarea placeholder="Tell us a little bit about yourself" className="resize-none" {...field} /></FormControl><FormMessage /></FormItem>)} />
                    <Button type="submit">Update profile</Button>
                    </form>
                </Form>
                </CardContent>
            </Card>
        </TabsContent>
        <TabsContent value="verification">
            <VerificationTab />
        </TabsContent>
        <TabsContent value="payouts">
            {isProjectOwner ? (
                appUser && <StripeOnboard user={appUser} />
            ) : appUser.payoutBlocked ? (
                 <Card>
                    <CardHeader>
                        <CardTitle>Payouts Blocked</CardTitle>
                        <CardDescription>Additional verification is required to enable payouts.</CardDescription>
                    </CardHeader>
                    <CardContent>
                        <Alert variant="destructive">
                            <AlertTriangle className="h-4 w-4" />
                            <AlertTitle>Action Required</AlertTitle>
                            <AlertDescription>
                                Your account is not eligible for automated payouts via Stripe. Please complete our manual verification process to enable payouts.
                            </AlertDescription>
                        </Alert>
                        <Button asChild className="mt-4">
                            <Link href="/dashboard/fallback-kyc">Start Manual Verification</Link>
                        </Button>
                    </CardContent>
                </Card>
            ) : (
                <Card>
                    <CardHeader>
                        <CardTitle>Payout Details</CardTitle>
                        <CardDescription>Manage your bank account for receiving royalty payments.</CardDescription>
                    </CardHeader>
                    <CardContent>
                        <Form {...payoutForm}>
                            <form onSubmit={payoutForm.handleSubmit(onPayoutSubmit)} className="space-y-8">
                                <FormField control={payoutForm.control} name="bankName" render={({ field }) => (<FormItem><FormLabel>Bank Name</FormLabel><FormControl><Input placeholder="e.g., Global Bank Inc." {...field} /></FormControl><FormMessage /></FormItem>)} />
                                <FormField control={payoutForm.control} name="accountHolderName" render={({ field }) => (<FormItem><FormLabel>Account Holder Name</FormLabel><FormControl><Input placeholder="e.g., John Doe" {...field} /></FormControl><FormMessage /></FormItem>)} />
                                <div className="grid md:grid-cols-2 gap-8">
                                    <FormField control={payoutForm.control} name="accountNumber" render={({ field }) => (<FormItem><FormLabel>Account Number / IBAN</FormLabel><FormControl><Input placeholder="Enter account number" {...field} /></FormControl><FormMessage /></FormItem>)} />
                                    <FormField control={payoutForm.control} name="swiftCode" render={({ field }) => (<FormItem><FormLabel>SWIFT / BIC Code</FormLabel><FormControl><Input placeholder="Enter SWIFT or BIC code" {...field} /></FormControl><FormMessage /></FormItem>)} />
                                </div>
                                <Button type="submit">Save Payout Details</Button>
                            </form>
                        </Form>
                    </CardContent>
                </Card>
            )}
        </TabsContent>
         <TabsContent value="security">
            <Card>
                <CardHeader>
                    <CardTitle>Security</CardTitle>
                    <CardDescription>Manage your account security settings.</CardDescription>
                </CardHeader>
                <CardContent>
                   <Form {...securityForm}>
                        <form onSubmit={securityForm.handleSubmit(onSecuritySubmit)} className="space-y-8">
                            <FormField
                                control={securityForm.control}
                                name="twoFactorEnabled"
                                render={({ field }) => (
                                    <FormItem className="flex flex-row items-center justify-between rounded-lg border p-4">
                                    <div className="space-y-0.5">
                                        <FormLabel className="text-base">Two-Factor Authentication</FormLabel>
                                        <p className="text-sm text-muted-foreground">
                                        Add an extra layer of security to your account.
                                        </p>
                                    </div>
                                    <FormControl>
                                        <Switch
                                        checked={field.value}
                                        onCheckedChange={field.onChange}
                                        />
                                    </FormControl>
                                    </FormItem>
                                )}
                            />
                            <Button type="submit">Update Security Settings</Button>
                        </form>
                   </Form>
                </CardContent>
            </Card>
        </TabsContent>
        <TabsContent value="settings">
            <Card><CardHeader><CardTitle>General Settings</CardTitle><CardDescription>Manage your language, timezone, and notification preferences.</CardDescription></CardHeader>
                <CardContent>
                   <Form {...settingsForm}>
                        <form onSubmit={settingsForm.handleSubmit(onSettingsSubmit)} className="space-y-8">
                            <FormField control={settingsForm.control} name="language" render={({ field }) => (<FormItem><FormLabel>Language</FormLabel><Select onValueChange={field.onChange} defaultValue={field.value}><FormControl><SelectTrigger><SelectValue placeholder="Select a language" /></SelectTrigger></FormControl><SelectContent><SelectItem value="en">English</SelectItem><SelectItem value="es">Español</SelectItem><SelectItem value="fr">Français</SelectItem></SelectContent></Select><FormMessage /></FormItem>)} />
                            <FormField control={settingsForm.control} name="timezone" render={({ field }) => (<FormItem><FormLabel>Timezone</FormLabel><Select onValueChange={field.onChange} defaultValue={field.value}><FormControl><SelectTrigger><SelectValue placeholder="Select a timezone" /></SelectTrigger></FormControl><SelectContent><SelectItem value="gmt-5">Eastern Time (GMT-5)</SelectItem><SelectItem value="gmt-8">Pacific Time (GMT-8)</SelectItem><SelectItem value="gmt">Greenwich Mean Time (GMT)</SelectItem></SelectContent></Select><FormMessage /></FormItem>)} />
                            <FormField control={settingsForm.control} name="emailNotifications" render={({ field }) => (<FormItem className="flex flex-row items-center justify-between rounded-lg border p-4"><div className="space-y-0.5"><FormLabel className="text-base">Email Notifications</FormLabel><p className="text-sm text-muted-foreground">Receive emails about project updates and platform news.</p></div><FormControl><Switch checked={field.value} onCheckedChange={field.onChange} /></FormControl></FormItem>)} />
                             <Button type="submit">Update settings</Button>
                        </form>
                   </Form>
                </CardContent>
            </Card>
        </TabsContent>
         <TabsContent value="delete_account">
            <Card className="border-destructive"><CardHeader><CardTitle>Delete Account</CardTitle><CardDescription>Permanently remove your account and all of your content from the platform. This action is not reversible.</CardDescription></CardHeader>
                <CardFooter className="flex justify-start">
                <AlertDialog>
                    <AlertDialogTrigger asChild><Button variant="destructive">Delete Account</Button></AlertDialogTrigger>
                    <AlertDialogContent>
                    <AlertDialogHeader><AlertDialogTitle>Are you absolutely sure?</AlertDialogTitle><AlertDialogDescription>This action cannot be undone. This will permanently delete your account and remove your data from our servers.</AlertDialogDescription></AlertDialogHeader>
                    <AlertDialogFooter><AlertDialogCancel>Cancel</AlertDialogCancel><AlertDialogAction className="bg-destructive hover:bg-destructive/90" onClick={onDeleteAccount}>Continue</AlertDialogAction></AlertDialogFooter>
                    </AlertDialogContent>
                </AlertDialog>
                </CardFooter>
            </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
