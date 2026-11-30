
// src/app/signup/page.tsx
'use client';

import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { AlertTriangle } from 'lucide-react';
import Link from 'next/link';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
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
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
  FormDescription,
} from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { Logo } from '@/components/logo';
import { useState } from 'react';
import { Briefcase, HandCoins, Loader2, ArrowRight, ArrowLeft, ShieldCheck, Landmark, User, MapPin } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/firebase';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { cn } from '@/lib/utils';
import type { UserRole } from '@/lib/types';
import { Label } from '@/components/ui/label';
import { gtm } from '@/lib/gtm';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { countries } from '@/lib/countries';
import { Stepper, StepperItem, StepperNext, StepperPrevious, useStepper } from '@/components/ui/stepper';

/**
 * @fileOverview Institutional Identity Ingestion Hub V33.
 * Multi-step tactical wizard for comprehensive KYC-1 registration.
 */

const signupSchema = z.object({
  // Step 1: Account
  role: z.enum(['PROJECT_OWNER', 'INVESTOR'], { required_error: 'Role node required.' }),
  email: z.string().email({ message: 'Valid institutional email required.' }),
  password: z.string().min(8, { message: 'Password must be at least 8 nodes.' }),
  
  // Step 2: Personal
  firstName: z.string().min(2, 'First name node required.'),
  lastName: z.string().min(2, 'Last name node required.'),
  dob: z.string().min(1, 'Date of birth required.'),
  phone: z.string().min(10, 'Valid phone node required.'),
  
  // Step 3: Geographical
  address: z.string().min(5, 'Physical address node required.'),
  city: z.string().min(2, 'City node required.'),
  zipCode: z.string().min(2, 'Postal node required.'),
  country: z.string().min(2, 'Jurisdiction selection required.'),
  
  // Step 4: Institutional
  sourceOfFunds: z.string().optional(),
  companyName: z.string().optional(),
});

type SignupValues = z.infer<typeof signupSchema>;

export default function SignupPage() {
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();
  const { signup } = useAuth();

  const form = useForm<SignupValues>({
    resolver: zodResolver(signupSchema),
    defaultValues: {
      role: 'INVESTOR',
      email: '',
      password: '',
      firstName: '',
      lastName: '',
      dob: '',
      phone: '',
      address: '',
      city: '',
      zipCode: '',
      country: '',
      sourceOfFunds: 'SALARY',
      companyName: '',
    },
  });

  const selectedRole = form.watch('role');

  async function onSubmit(values: SignupValues) {
    setIsLoading(true);
    setError(null);
    try {
        await signup(values.email, values.password, { 
            displayName: `${values.firstName} ${values.lastName}`,
            firstName: values.firstName,
            lastName: values.lastName,
            role: values.role as UserRole,
            dob: values.dob,
            phone: values.phone,
            address: values.address,
            city: values.city,
            zipCode: values.zipCode,
            country: values.country,
            sourceOfFunds: values.sourceOfFunds,
            companyName: values.companyName,
        } as any);

        gtm.push({ event: 'signup_complete', role: values.role });
        window.location.href = '/dashboard';
    } catch (err: any) {
        setError(err.message || "Institutional ingestion fault. Synchronize and retry.");
        setIsLoading(false);
    }
  }

  return (
    <div className="flex items-center justify-center min-h-screen bg-[#020617] py-20 px-4">
      <Card className="w-full max-w-2xl rounded-none border-2 border-primary/20 shadow-2xl bg-white overflow-hidden">
        <CardHeader className="text-center border-b bg-secondary/5 py-8">
          <Link href="/" className="flex items-center justify-center mb-6">
            <Logo />
          </Link>
          <CardTitle className="text-2xl font-black uppercase tracking-tighter">Initialize Identity Node</CardTitle>
          <CardDescription className="text-[10px] font-bold uppercase tracking-[0.2em] opacity-60">Authorize institutional path transit.</CardDescription>
        </CardHeader>
        <CardContent className="p-10">
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-10">
                <Stepper initialStep={0} clickable={false}>
                    {/* STEP 1: AUTHENTICATION NODES */}
                    <StepperItem label="AUTH">
                        <div className="space-y-8 pt-8">
                            <FormField control={form.control} name="role" render={({ field }) => (
                                <FormItem className="space-y-4">
                                    <FormLabel className="text-[10px] font-black uppercase">Protocol Role Selection</FormLabel>
                                    <FormControl>
                                        <RadioGroup onValueChange={field.onChange} defaultValue={field.value} className="grid grid-cols-2 gap-4">
                                            <FormItem><FormControl>
                                                <Card className={cn("cursor-pointer transition-all rounded-none border-2", selectedRole === 'PROJECT_OWNER' ? "border-primary bg-primary/5" : "border-border hover:border-primary/50")}>
                                                    <RadioGroupItem value="PROJECT_OWNER" id="owner" className="sr-only"/>
                                                    <Label htmlFor="owner" className="cursor-pointer p-6 flex flex-col items-center text-center gap-3">
                                                        <Briefcase className={cn("h-6 w-6", selectedRole === 'PROJECT_OWNER' ? "text-primary" : "text-muted-foreground")} />
                                                        <p className="text-[10px] font-black uppercase tracking-widest">Project Owner</p>
                                                    </Label>
                                                </Card>
                                            </FormControl></FormItem>
                                            <FormItem><FormControl>
                                                <Card className={cn("cursor-pointer transition-all rounded-none border-2", selectedRole === 'INVESTOR' ? "border-primary bg-primary/5" : "border-border hover:border-primary/50")}>
                                                    <RadioGroupItem value="INVESTOR" id="investor" className="sr-only"/>
                                                    <Label htmlFor="investor" className="cursor-pointer p-6 flex flex-col items-center text-center gap-3">
                                                        <HandCoins className={cn("h-6 w-6", selectedRole === 'INVESTOR' ? "text-primary" : "text-muted-foreground")} />
                                                        <p className="text-[10px] font-black uppercase tracking-widest">Investor</p>
                                                    </Label>
                                                </Card>
                                            </FormControl></FormItem>
                                        </RadioGroup>
                                    </FormControl>
                                </FormItem>
                            )} />
                            <div className="grid md:grid-cols-2 gap-6">
                                <FormField control={form.control} name="email" render={({ field }) => (
                                    <FormItem><FormLabel className="text-[10px] font-black uppercase">Institutional Email</FormLabel><FormControl><Input placeholder="node@3jn.os" {...field} className="rounded-none border-2 h-12" /></FormControl><FormMessage /></FormItem>
                                )} />
                                <FormField control={form.control} name="password" render={({ field }) => (
                                    <FormItem><FormLabel className="text-[10px] font-black uppercase">Secure Key node</FormLabel><FormControl><Input type="password" {...field} className="rounded-none border-2 h-12" /></FormControl><FormMessage /></FormItem>
                                )} />
                            </div>
                            <div className="flex justify-end pt-6"><StepperNext className="rounded-none font-black text-xs h-12 px-8 uppercase tracking-widest">spec identity node <ArrowRight size={14} className="ml-2"/></StepperNext></div>
                        </div>
                    </StepperItem>

                    {/* STEP 2: PERSONAL SPECIFICATION */}
                    <StepperItem label="SPEC">
                        <div className="space-y-8 pt-8">
                             <div className="grid md:grid-cols-2 gap-6">
                                <FormField control={form.control} name="firstName" render={({ field }) => (
                                    <FormItem><FormLabel className="text-[10px] font-black uppercase">Legal Given Name</FormLabel><FormControl><Input placeholder="First Name" {...field} className="rounded-none border-2 h-12" /></FormControl><FormMessage /></FormItem>
                                )} />
                                <FormField control={form.control} name="lastName" render={({ field }) => (
                                    <FormItem><FormLabel className="text-[10px] font-black uppercase">Legal Surname</FormLabel><FormControl><Input placeholder="Last Name" {...field} className="rounded-none border-2 h-12" /></FormControl><FormMessage /></FormItem>
                                )} />
                            </div>
                            <div className="grid md:grid-cols-2 gap-6">
                                <FormField control={form.control} name="dob" render={({ field }) => (
                                    <FormItem><FormLabel className="text-[10px] font-black uppercase">Node Cycle (DOB)</FormLabel><FormControl><Input type="date" {...field} className="rounded-none border-2 h-12" /></FormControl><FormMessage /></FormItem>
                                )} />
                                <FormField control={form.control} name="phone" render={({ field }) => (
                                    <FormItem><FormLabel className="text-[10px] font-black uppercase">Comms Node (Phone)</FormLabel><FormControl><Input placeholder="+44 ..." {...field} className="rounded-none border-2 h-12" /></FormControl><FormMessage /></FormItem>
                                )} />
                            </div>
                            <div className="flex justify-between pt-6"><StepperPrevious className="rounded-none font-black text-xs h-12 px-8 uppercase tracking-widest">Back</StepperPrevious><StepperNext className="rounded-none font-black text-xs h-12 px-8 uppercase tracking-widest">Locate Node <ArrowRight size={14} className="ml-2"/></StepperNext></div>
                        </div>
                    </StepperItem>

                    {/* STEP 3: GEOGRAPHICAL TELEMETRY */}
                    <StepperItem label="LOCATION">
                        <div className="space-y-8 pt-8">
                            <FormField control={form.control} name="address" render={({ field }) => (
                                <FormItem><FormLabel className="text-[10px] font-black uppercase">Residential spec (Line 1)</FormLabel><FormControl><Input placeholder="Building, Street" {...field} className="rounded-none border-2 h-12" /></FormControl><FormMessage /></FormItem>
                            )} />
                            <div className="grid md:grid-cols-2 gap-6">
                                <FormField control={form.control} name="city" render={({ field }) => (
                                    <FormItem><FormLabel className="text-[10px] font-black uppercase">City Node</FormLabel><FormControl><Input placeholder="City" {...field} className="rounded-none border-2 h-12" /></FormControl><FormMessage /></FormItem>
                                )} />
                                <FormField control={form.control} name="zipCode" render={({ field }) => (
                                    <FormItem><FormLabel className="text-[10px] font-black uppercase">Postal Index</FormLabel><FormControl><Input placeholder="ZIP/Postcode" {...field} className="rounded-none border-2 h-12" /></FormControl><FormMessage /></FormItem>
                                )} />
                            </div>
                            <FormField control={form.control} name="country" render={({ field }) => (
                                <FormItem><FormLabel className="text-[10px] font-black uppercase">Jurisdiction</FormLabel><Select onValueChange={field.onChange} defaultValue={field.value}><FormControl><SelectTrigger className="rounded-none h-12 border-2"><SelectValue placeholder="Select Jurisdiction" /></SelectTrigger></FormControl><SelectContent>{countries.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent></Select><FormMessage /></FormItem>
                            )} />
                            <div className="flex justify-between pt-6"><StepperPrevious className="rounded-none font-black text-xs h-12 px-8 uppercase tracking-widest">Back</StepperPrevious><StepperNext className="rounded-none font-black text-xs h-12 px-8 uppercase tracking-widest">Institutional Acknowledgment <ArrowRight size={14} className="ml-2"/></StepperNext></div>
                        </div>
                    </StepperItem>

                    {/* STEP 4: INSTITUTIONAL DISCLOSURE */}
                    <StepperItem label="GOVERNANCE">
                        <div className="space-y-8 pt-8">
                            {selectedRole === 'INVESTOR' ? (
                                <FormField control={form.control} name="sourceOfFunds" render={({ field }) => (
                                    <FormItem><FormLabel className="text-[10px] font-black uppercase">Primary Source of Funds</FormLabel><Select onValueChange={field.onChange} defaultValue={field.value}><FormControl><SelectTrigger className="rounded-none h-12 border-2"><SelectValue placeholder="Select Source" /></SelectTrigger></FormControl><SelectContent>
                                        <SelectItem value="SALARY">SALARY / EMPLOYMENT</SelectItem>
                                        <SelectItem value="INVESTMENT">INVESTMENT YIELDS</SelectItem>
                                        <SelectItem value="INHERITANCE">INHERITANCE</SelectItem>
                                        <SelectItem value="BUSINESS">BUSINESS PROFITS</SelectItem>
                                    </SelectContent></Select><FormDescription className="text-[10px] font-bold uppercase opacity-50">Standard institutional risk disclosure node.</FormDescription></FormItem>
                                )} />
                            ) : (
                                <FormField control={form.control} name="companyName" render={({ field }) => (
                                    <FormItem><FormLabel className="text-[10px] font-black uppercase">Legal Entity Name</FormLabel><FormControl><Input placeholder="Registered Company Name" {...field} className="rounded-none border-2 h-12" /></FormControl><FormDescription className="text-[10px] font-bold uppercase opacity-50">Business verification node required for project Owners.</FormDescription></FormItem>
                                )} />
                            )}

                            <div className="p-6 bg-secondary/10 border-2 border-dashed border-primary/20 space-y-4">
                                <div className="flex items-center gap-3">
                                    <ShieldCheck className="text-primary w-5 h-5" />
                                    <p className="text-[10px] font-black uppercase tracking-widest">Compliance Protocol Alignment</p>
                                </div>
                                <p className="text-[10px] font-bold uppercase leading-relaxed text-muted-foreground">
                                    By authorizing this identity node, you affirm that the provided telemetry is 100% accurate. 3JN Intelligence OS utilizes this data to generate your mandatory KYC/AML compliance profile.
                                </p>
                            </div>

                            {error && <Alert variant="destructive" className="rounded-none"><AlertTriangle className="h-4 w-4" /><AlertTitle>Transit Fault</AlertTitle><AlertDescription>{error}</AlertDescription></Alert>}

                            <div className="flex justify-between pt-6">
                                <StepperPrevious className="rounded-none font-black text-xs h-12 px-8 uppercase tracking-widest">Back</StepperPrevious>
                                <Button type="submit" disabled={isLoading} className="rounded-none font-black text-xs h-12 px-10 uppercase tracking-widest bg-primary shadow-xl shadow-primary/20">
                                    {isLoading ? <Loader2 className="mr-2 animate-spin h-4 w-4" /> : 'Acknowledge & Deploy Node'}
                                </Button>
                            </div>
                        </div>
                    </StepperItem>
                </Stepper>
            </form>
          </Form>
        </CardContent>
        <CardFooter className="bg-secondary/5 py-6 justify-center border-t">
          <p className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
            Stakeholder node already synchronized?{' '}
            <Link href="/login" className="text-primary font-black hover:underline underline-offset-4">
              Authorize session
            </Link>
          </p>
        </CardFooter>
      </Card>
    </div>
  );
}
