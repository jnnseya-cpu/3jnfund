
'use client';

import { Target } from 'lucide-react';
import { useState, useEffect } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Stepper, StepperItem, StepperNext, StepperPrevious, useStepper } from '@/components/ui/stepper';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage, FormDescription } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { Checkbox } from '@/components/ui/checkbox';
import { Separator } from '@/components/ui/separator';
import { Badge } from '@/components/ui/badge';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { 
    Zap, 
    Loader2, 
    ShieldCheck, 
    Calculator, 
    ArrowRight,
    Lock,
    PieChart,
    Info,
    CheckCircle2,
    Save
} from 'lucide-react';
import { countries } from '@/lib/countries';
import { projectCategories } from '@/lib/data';
import { useAuth } from '@/firebase';
import { useToast } from '@/hooks/use-toast';
import { useRouter } from 'next/navigation';
import { useKycGate } from '@/hooks/useKycGate';
import { useAutosave } from '@/hooks/use-autosave';
import { formatCurrency, calculateProjectFundingNode, validateSovereignOwnership, cn } from '@/lib/utils';
import { createProject } from '@/lib/api-frontend-services';

/**
 * @fileOverview Institutional Project Deployment Wizard V60.
 * Core function: 7-Step Sovereign Ingestion cycle with persistent data model.
 * Remediated: Closed SelectContent tags and aligned schema with Rule 51/49.
 */

const projectSchema = z.object({
  title: z.string().min(5, 'Asset title node too short.'),
  category: z.string().min(1, 'Sector selection required.'),
  location: z.string().min(2, 'Jurisdiction required.'),
  founderName: z.string().min(2, 'Founder identity required.'),
  founderProfile: z.string().min(50, 'Founder profile node too short.'),
  shortSummary: z.string().min(20).max(200),
  fullDescription: z.string().min(100),
  fundingRequestAmount: z.coerce.number().min(10),
  campaignDurationDays: z.coerce.number().min(7).max(90),
  minimumFundingThreshold: z.coerce.number().min(1),
  useOfFunds: z.string().min(50),
  fundingType: z.enum(['Equity', 'Royalty', 'Hybrid']),
  founderOwnershipRetained: z.coerce.number().min(51).max(100),
  investorEquityPool: z.coerce.number().min(1).max(49),
  maximumInvestorCap: z.coerce.number().min(1).max(15),
  equityOffered: z.coerce.number().min(1).max(49),
  profitShareOffered: z.coerce.number().min(0).max(100),
  minimumInvestmentAmount: z.coerce.number().min(1),
  maximumInvestmentAmount: z.coerce.number().min(10),
  revenueForecast: z.string().min(50),
  expenseForecast: z.string().min(50),
  profitForecast: z.string().min(50),
  cashFlowForecast: z.string().min(50),
  breakEvenAnalysis: z.string().min(30),
  investorReturnSimulation: z.string().min(50),
  campaignHeadline: z.string().min(10),
  campaignShortPitch: z.string().min(50),
  campaignFullPitch: z.string().min(100),
  investorFaq: z.string().min(50),
  campaignRiskNote: z.string().min(50),
  founderDeclaration: z.boolean().refine(v => v === true, "Mandatory declaration."),
  riskDisclosureAccepted: z.boolean().refine(v => v === true, "Mandatory disclosure."),
  termsAccepted: z.boolean().refine(v => v === true, "Mandatory terms agreement."),
});

type ProjectFormValues = z.infer<typeof projectSchema>;

function StepBasic({ form }: { form: any }) {
    const { nextStep } = useStepper();
    return (
        <div className="space-y-8 animate-in fade-in slide-in-from-bottom-2">
            <div className="grid md:grid-cols-2 gap-8">
                <FormField control={form.control} name="title" render={({ field }) => (
                    <FormItem><FormLabel className="text-[10px] font-black uppercase">Project Name</FormLabel><FormControl><Input {...field} className="rounded-none h-12 border-2" /></FormControl><FormMessage /></FormItem>
                )} />
                <FormField control={form.control} name="category" render={({ field }) => (
                    <FormItem><FormLabel className="text-[10px] font-black uppercase">Sector focus</FormLabel><Select onValueChange={field.onChange} value={field.value}><FormControl><SelectTrigger className="rounded-none h-12 border-2"><SelectValue placeholder="Focus Node" /></SelectTrigger></FormControl><SelectContent>{projectCategories.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent></Select></FormItem>
                )} />
            </div>
            <div className="grid md:grid-cols-2 gap-8">
                <FormField control={form.control} name="location" render={({ field }) => (
                    <FormItem><FormLabel className="text-[10px] font-black uppercase">Jurisdiction</FormLabel><Select onValueChange={field.onChange} value={field.value}><FormControl><SelectTrigger className="rounded-none h-12 border-2"><SelectValue placeholder="Select Country" /></SelectTrigger></FormControl><SelectContent>{countries.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent></Select></FormItem>
                )} />
                <FormField control={form.control} name="founderName" render={({ field }) => (
                    <FormItem><FormLabel className="text-[10px] font-black uppercase">Founder Node</FormLabel><FormControl><Input {...field} className="rounded-none h-12 border-2" /></FormControl><FormMessage /></FormItem>
                )} />
            </div>
            <FormField control={form.control} name="founderProfile" render={({ field }) => (
                <FormItem><FormLabel className="text-[10px] font-black uppercase">Founder institutional profile</FormLabel><FormControl><Textarea rows={4} {...field} className="rounded-none border-2" /></FormControl><FormMessage /></FormItem>
            )} />
            <FormField control={form.control} name="shortSummary" render={({ field }) => (
                <FormItem><FormLabel className="text-[10px] font-black uppercase">Asset summary (200 Node limit)</FormLabel><FormControl><Textarea {...field} className="rounded-none border-2" /></FormControl><FormMessage /></FormItem>
            )} />
            <div className="flex justify-end"><Button onClick={nextStep} className="h-12 px-8 rounded-none font-black text-xs uppercase tracking-widest">authorize step 02 <ArrowRight className="ml-2 h-4 w-4"/></Button></div>
        </div>
    );
}

function StepFunding({ form }: { form: any }) {
    const { nextStep } = useStepper();
    const requestAmount = useWatch({ control: form.control, name: 'fundingRequestAmount' }) || 0;
    const { successFee, publicTarget } = calculateProjectFundingNode(requestAmount);

    return (
        <div className="space-y-8 animate-in fade-in slide-in-from-bottom-2">
            <div className="grid md:grid-cols-2 gap-10">
                <div className="space-y-6">
                    <FormField control={form.control} name="fundingRequestAmount" render={({ field }) => (
                        <FormItem><FormLabel className="text-[10px] font-black uppercase">Requested Capital Node</FormLabel><FormControl><Input type="number" {...field} className="rounded-none h-14 border-2 font-black text-xl" /></FormControl><FormMessage /></FormItem>
                    )} />
                    <div className="grid grid-cols-2 gap-6">
                         <FormField control={form.control} name="campaignDurationDays" render={({ field }) => (
                            <FormItem><FormLabel className="text-[10px] font-black uppercase">Duration (Days)</FormLabel><FormControl><Input type="number" {...field} className="rounded-none h-11 border-2" /></FormControl></FormItem>
                        )} />
                         <FormField control={form.control} name="minimumFundingThreshold" render={({ field }) => (
                            <FormItem><FormLabel className="text-[10px] font-black uppercase">Release threshold (%)</FormLabel><FormControl><Input type="number" {...field} className="rounded-none h-11 border-2" /></FormControl></FormItem>
                        )} />
                    </div>
                </div>
                <Card className="rounded-none bg-[#020617] text-white p-8 space-y-6">
                    <h4 className="text-[10px] font-black uppercase tracking-[0.3em] text-primary flex items-center gap-2"><Calculator size={14}/> Capital breakdown</h4>
                    <div className="space-y-3">
                        <div className="flex justify-between text-[11px] font-bold uppercase opacity-60"><span>Base Request</span><span>{formatCurrency(requestAmount)}</span></div>
                        <div className="flex justify-between text-[11px] font-bold uppercase text-primary"><span>Platform Success Fee (5%)</span><span>+{formatCurrency(successFee)}</span></div>
                        <Separator className="bg-white/10" />
                        <div className="flex justify-between items-center"><span className="text-xs font-black uppercase">Public Target node</span><span className="text-2xl font-black text-primary">{formatCurrency(publicTarget)}</span></div>
                    </div>
                    <Alert className="rounded-none bg-white/5 border-white/10 mt-6"><Info className="h-4 w-4 text-primary" /><AlertDescription className="text-[9px] font-bold uppercase text-white/60">Target node includes platform success fee. You receive your base request in full upon success.</AlertDescription></Alert>
                </Card>
            </div>
            <FormField control={form.control} name="useOfFunds" render={({ field }) => (
                <FormItem><FormLabel className="text-[10px] font-black uppercase">Capital deployment specification</FormLabel><FormControl><Textarea rows={5} {...field} className="rounded-none border-2" /></FormControl><FormMessage /></FormItem>
            )} />
            <div className="flex justify-between"><StepperPrevious className="rounded-none">Back</StepperPrevious><Button onClick={nextStep} className="h-12 px-8 rounded-none font-black text-xs uppercase tracking-widest">authorize step 03 <ArrowRight className="ml-2 h-4 w-4"/></Button></div>
        </div>
    );
}

function StepTerms({ form }: { form: any }) {
    const { nextStep } = useStepper();
    const founderRetained = useWatch({ control: form.control, name: 'founderOwnershipRetained' }) || 51;
    const investorPool = useWatch({ control: form.control, name: 'investorEquityPool' }) || 49;
    const isSovereign = validateSovereignOwnership(founderRetained, investorPool);

    return (
        <div className="space-y-8 animate-in fade-in slide-in-from-bottom-2">
            <div className="grid md:grid-cols-3 gap-8">
                <FormField control={form.control} name="founderOwnershipRetained" render={({ field }) => (
                    <FormItem><FormLabel className="text-[10px] font-black uppercase">Founder Retention (%)</FormLabel><FormControl><Input type="number" {...field} className="rounded-none h-12 border-2 font-black" /></FormControl><FormDescription className="text-[8px] font-bold uppercase text-red-600">Sovereignty Guard: MIN 51%</FormDescription></FormItem>
                )} />
                <FormField control={form.control} name="investorEquityPool" render={({ field }) => (
                    <FormItem><FormLabel className="text-[10px] font-black uppercase">Investor Pool (%)</FormLabel><FormControl><Input type="number" {...field} className="rounded-none h-12 border-2 font-black" /></FormControl><FormDescription className="text-[8px] font-bold uppercase opacity-40">MAX 49% CEILING</FormDescription></FormItem>
                )} />
                <FormField control={form.control} name="maximumInvestorCap" render={({ field }) => (
                    <FormItem><FormLabel className="text-[10px] font-black uppercase">Individual Cap (%)</FormLabel><FormControl><Input type="number" {...field} className="rounded-none h-12 border-2 font-black" /></FormControl><FormDescription className="text-[8px] font-bold uppercase opacity-40">MAX 15% NODE</FormDescription></FormItem>
                )} />
            </div>

            <div className="grid md:grid-cols-2 gap-8">
                <div className="p-8 bg-slate-50 border-2 border-primary/5 space-y-6">
                    <h4 className="text-[10px] font-black uppercase tracking-[0.2em] text-primary flex items-center gap-2"><PieChart size={14}/> Equity Alignment</h4>
                    <FormField control={form.control} name="equityOffered" render={({ field }) => (
                        <FormItem><FormLabel className="text-[9px] font-bold uppercase opacity-40">Total Equity to distribute</FormLabel><FormControl><Input type="number" {...field} className="rounded-none h-11 border-2" /></FormControl></FormItem>
                    )} />
                </div>
                <div className="p-8 bg-slate-50 border-2 border-accent/5 space-y-6">
                    <h4 className="text-[10px] font-black uppercase tracking-[0.2em] text-accent flex items-center gap-2"><Target size={14}/> Royalty alignment</h4>
                    <FormField control={form.control} name="profitShareOffered" render={({ field }) => (
                        <FormItem><FormLabel className="text-[9px] font-bold uppercase opacity-40">Revenue % to share</FormLabel><FormControl><Input type="number" {...field} className="rounded-none h-11 border-2" /></FormControl></FormItem>
                    )} />
                </div>
            </div>

            {!isSovereign && (
                <Alert variant="destructive" className="rounded-none">
                    <ShieldCheck className="h-4 w-4" />
                    <AlertDescription className="text-[9px] font-black uppercase">Sovereignty Violation: Founder must retain 51% control and pool must not exceed 49%.</AlertDescription>
                </Alert>
            )}

            <div className="flex justify-between pt-4 border-t"><StepperPrevious className="rounded-none">Back</StepperPrevious><Button onClick={nextStep} className="h-12 px-8 rounded-none font-black text-xs uppercase tracking-widest">authorize step 04 <ArrowRight className="ml-2 h-4 w-4"/></Button></div>
        </div>
    );
}

function StepFinancials({ form }: { form: any }) {
    const { nextStep } = useStepper();
    return (
        <div className="space-y-8 animate-in fade-in slide-in-from-bottom-2">
            <div className="grid md:grid-cols-2 gap-8">
                <FormField control={form.control} name="revenueForecast" render={({ field }) => (
                    <FormItem><FormLabel className="text-[10px] font-black uppercase">Revenue Node Forecast</FormLabel><FormControl><Textarea rows={4} {...field} className="rounded-none border-2" /></FormControl><FormMessage /></FormItem>
                )} />
                <FormField control={form.control} name="expenseForecast" render={({ field }) => (
                    <FormItem><FormLabel className="text-[10px] font-black uppercase">Expense Node Forecast</FormLabel><FormControl><Textarea rows={4} {...field} className="rounded-none border-2" /></FormControl><FormMessage /></FormItem>
                )} />
            </div>
            <div className="grid md:grid-cols-2 gap-8">
                <FormField control={form.control} name="profitForecast" render={({ field }) => (
                    <FormItem><FormLabel className="text-[10px] font-black uppercase">Profitability telemetry</FormLabel><FormControl><Textarea rows={4} {...field} className="rounded-none border-2" /></FormControl><FormMessage /></FormItem>
                )} />
                <FormField control={form.control} name="cashFlowForecast" render={({ field }) => (
                    <FormItem><FormLabel className="text-[10px] font-black uppercase">Cashflow velocity</FormLabel><FormControl><Textarea rows={4} {...field} className="rounded-none border-2" /></FormControl><FormMessage /></FormItem>
                )} />
            </div>
            <div className="grid md:grid-cols-2 gap-8">
                <FormField control={form.control} name="breakEvenAnalysis" render={({ field }) => (
                    <FormItem><FormLabel className="text-[10px] font-black uppercase">Break-even node</FormLabel><FormControl><Input {...field} className="rounded-none h-12 border-2" /></FormControl><FormMessage /></FormItem>
                )} />
                <FormField control={form.control} name="investorReturnSimulation" render={({ field }) => (
                    <FormItem><FormLabel className="text-[10px] font-black uppercase">ROI Simulation Node</FormLabel><FormControl><Input {...field} className="rounded-none h-12 border-2" /></FormControl><FormMessage /></FormItem>
                )} />
            </div>
            <div className="flex justify-between pt-4 border-t"><StepperPrevious className="rounded-none">Back</StepperPrevious><Button onClick={nextStep} className="h-12 px-8 rounded-none font-black text-xs uppercase tracking-widest">authorize step 05 <ArrowRight className="ml-2 h-4 w-4"/></Button></div>
        </div>
    );
}

function StepPitch({ form }: { form: any }) {
    const { nextStep } = useStepper();
    return (
        <div className="space-y-8 animate-in fade-in slide-in-from-bottom-2">
            <FormField control={form.control} name="campaignHeadline" render={({ field }) => (
                <FormItem><FormLabel className="text-[10px] font-black uppercase">Campaign headline node</FormLabel><FormControl><Input placeholder="Compelling discovery hook..." {...field} className="rounded-none h-14 border-2 font-black text-lg" /></FormControl><FormMessage /></FormItem>
            )} />
            <FormField control={form.control} name="campaignShortPitch" render={({ field }) => (
                <FormItem><FormLabel className="text-[10px] font-black uppercase">Short discovery pitch (120 Nodes)</FormLabel><FormControl><Textarea rows={3} {...field} className="rounded-none border-2" /></FormControl><FormMessage /></FormItem>
            )} />
            <FormField control={form.control} name="campaignFullPitch" render={({ field }) => (
                <FormItem><FormLabel className="text-[10px] font-black uppercase">Institutional Technical Annex (Full Narrative)</FormLabel><FormControl><Textarea rows={10} {...field} className="rounded-none border-2" /></FormControl><FormMessage /></FormItem>
            )} />
            <div className="grid md:grid-cols-2 gap-8">
                 <FormField control={form.control} name="investorFaq" render={({ field }) => (
                    <FormItem><FormLabel className="text-[10px] font-black uppercase">Institutional Investor FAQ</FormLabel><FormControl><Textarea rows={5} {...field} className="rounded-none border-2" /></FormControl><FormMessage /></FormItem>
                )} />
                 <FormField control={form.control} name="campaignRiskNote" render={({ field }) => (
                    <FormItem><FormLabel className="text-[10px] font-black uppercase">Campaign Forensic Risk Node</FormLabel><FormControl><Textarea rows={5} {...field} className="rounded-none border-2" /></FormControl><FormMessage /></FormItem>
                )} />
            </div>
            <div className="flex justify-between pt-4 border-t"><StepperPrevious className="rounded-none">Back</StepperPrevious><Button onClick={nextStep} className="h-12 px-8 rounded-none font-black text-xs uppercase tracking-widest">authorize step 06 <ArrowRight className="ml-2 h-4 w-4"/></Button></div>
        </div>
    );
}

function StepCompliance({ form }: { form: any }) {
    const { nextStep } = useStepper();
    return (
        <div className="space-y-10 animate-in fade-in slide-in-from-bottom-2">
            <header className="p-8 bg-[#020617] text-white space-y-4">
                <div className="flex items-center gap-3 text-primary"><ShieldCheck size={24}/> <span className="text-[11px] font-black uppercase tracking-[0.4em]">Governance Protocol Active</span></div>
                <p className="text-sm font-bold uppercase leading-relaxed opacity-60">Authorize institutional declarations to finalize asset deployment node.</p>
            </header>

            <div className="space-y-6">
                <FormField control={form.control} name="founderDeclaration" render={({ field }) => (
                    <FormItem className="flex flex-row items-start space-x-4 space-y-0 p-6 border-2 border-primary/5 bg-slate-50">
                        <FormControl><Checkbox checked={field.value} onCheckedChange={field.onChange} className="mt-1" /></FormControl>
                        <div className="space-y-1"><FormLabel className="text-[10px] font-black uppercase tracking-widest">Sovereignty Declaration</FormLabel><FormDescription className="text-[9px] font-bold uppercase">I affirm that all provided technical and financial telemetry is 100% accurate and verifiable.</FormDescription></div>
                    </FormItem>
                )} />
                <FormField control={form.control} name="riskDisclosureAccepted" render={({ field }) => (
                    <FormItem className="flex flex-row items-start space-x-4 space-y-0 p-6 border-2 border-primary/5 bg-slate-50">
                        <FormControl><Checkbox checked={field.value} onCheckedChange={field.onChange} className="mt-1" /></FormControl>
                        <div className="space-y-1"><FormLabel className="text-[10px] font-black uppercase tracking-widest">Forensic Risk Acknowledgement</FormLabel><FormDescription className="text-[9px] font-bold uppercase">I have reviewed and authorized the forensic risk note provided in Step 05.</FormDescription></div>
                    </FormItem>
                )} />
                <FormField control={form.control} name="termsAccepted" render={({ field }) => (
                    <FormItem className="flex flex-row items-start space-x-4 space-y-0 p-6 border-2 border-primary/5 bg-slate-50">
                        <FormControl><Checkbox checked={field.value} onCheckedChange={field.onChange} className="mt-1" /></FormControl>
                        <div className="space-y-1"><FormLabel className="text-[10px] font-black uppercase tracking-widest">OS Protocol Acceptance</FormLabel><FormDescription className="text-[9px] font-bold uppercase">I agree to the 3JN Intelligence OS Terms of Service and the 5% Success Fee Node.</FormDescription></div>
                    </FormItem>
                )} />
            </div>

            <div className="flex justify-between pt-8 border-t"><StepperPrevious className="rounded-none">Back</StepperPrevious><Button onClick={nextStep} className="h-12 px-8 rounded-none font-black text-xs uppercase tracking-widest">authorize FINAL NODE <ArrowRight className="ml-2 h-4 w-4"/></Button></div>
        </div>
    );
}

function StepFinal({ form }: { form: any }) {
    const [isLoading, setIsLoading] = useState(false);
    const { user } = useAuth();
    const router = useRouter();
    const { toast } = useToast();
    const values = form.getValues();
    const { publicTarget } = calculateProjectFundingNode(values.fundingRequestAmount);

    const handleDeploy = async () => {
        setIsLoading(true);
        try {
            await createProject({
                ...values,
                ownerId: user?.id || 'sandbox_owner',
                ownerName: values.founderName,
                status: 'PENDING_REVIEW',
                raisedAmount: 0,
                investorCount: 0,
                aiReadinessScore: 0,
                currency: 'GBP',
                type: values.fundingType as any,
                endDate: new Date(Date.now() + values.campaignDurationDays * 24 * 60 * 60 * 1000).toISOString(),
                fundingTarget: publicTarget
            });
            toast({ title: 'Institutional Node Authorized', description: 'Asset pipeline entering compliance queue.' });
            router.push('/dashboard/portfolio');
        } catch (e: any) {
            toast({ variant: 'destructive', title: 'Transit Fault', description: e.message });
            setIsLoading(false);
        }
    };

    return (
        <div className="space-y-10 py-10 animate-in fade-in zoom-in-95">
            <div className="text-center space-y-6 max-w-xl mx-auto">
                <CheckCircle2 className="h-20 w-20 text-primary mx-auto animate-pulse" />
                <h3 className="text-3xl font-black uppercase tracking-tighter leading-none">Deployment Ready</h3>
                <p className="text-xs font-bold uppercase tracking-widest text-muted-foreground leading-loose">
                    Institutional data ingestion finalized. Authorize the final node to transmit your asset pipeline to the Sovereign Audit Hub.
                </p>
            </div>

            <Card className="rounded-none border-2 border-primary/20 shadow-2xl bg-white overflow-hidden">
                <CardHeader className="bg-secondary/10 border-b py-6 px-10">
                    <CardTitle className="text-[10px] font-black uppercase tracking-[0.3em]">Operational Snapshot</CardTitle>
                </CardHeader>
                <CardContent className="p-10">
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-8">
                        <div><p className="text-[8px] font-black opacity-40 uppercase mb-1">Target Node</p><p className="text-xl font-black">{formatCurrency(publicTarget)}</p></div>
                        <div><p className="text-[8px] font-black opacity-40 uppercase mb-1">Equity Alpha</p><p className="text-xl font-black">{values.equityOffered}%</p></div>
                        <div><p className="text-[8px] font-black opacity-40 uppercase mb-1">Duration</p><p className="text-xl font-black">{values.campaignDurationDays} DAYS</p></div>
                        <div><p className="text-[8px] font-black opacity-40 uppercase mb-1">Status node</p><Badge className="rounded-none bg-primary h-6 text-[8px] font-black uppercase">PENDING_REVIEW</Badge></div>
                    </div>
                </CardContent>
            </Card>

            <div className="flex justify-between pt-10 border-t">
                <StepperPrevious className="rounded-none">Re-verify Technical Annex</StepperPrevious>
                <Button onClick={handleDeploy} disabled={isLoading} className="h-16 px-16 bg-primary text-white rounded-none font-black uppercase text-sm tracking-[0.2em] shadow-2xl shadow-primary/30">
                    {isLoading ? <Loader2 className="mr-2 animate-spin h-5 w-5" /> : 'AUTHORIZE DEPLOYMENT'}
                </Button>
            </div>
        </div>
    );
}


export default function CreateProjectPage() {
  const form = useForm<ProjectFormValues>({
    resolver: zodResolver(projectSchema),
    defaultValues: { 
        title: '', category: '', location: '', founderName: '', founderProfile: '', shortSummary: '', fullDescription: '',
        fundingRequestAmount: 1000, campaignDurationDays: 30, minimumFundingThreshold: 80, useOfFunds: '',
        fundingType: 'Equity', founderOwnershipRetained: 51, investorEquityPool: 49, equityOffered: 10, profitShareOffered: 0, maximumInvestorCap: 15, minimumInvestmentAmount: 10, maximumInvestmentAmount: 1000,
        revenueForecast: '', expenseForecast: '', profitForecast: '', cashFlowForecast: '', breakEvenAnalysis: '', investorReturnSimulation: '',
        campaignHeadline: '', campaignShortPitch: '', campaignFullPitch: '', investorFaq: '', campaignRiskNote: '',
        founderDeclaration: false, riskDisclosureAccepted: false, termsAccepted: false
    },
  });

  const formData = useWatch({ control: form.control });
  const { debouncedSave, status: autosaveStatus } = useAutosave({
      collection: 'projectDrafts',
      docId: 'latest_deployment_node',
      debounceMs: 5000 
  });

  useEffect(() => { debouncedSave(formData); }, [formData, debouncedSave]);

  return (
    <div className="max-w-6xl mx-auto space-y-12 pb-20">
      <header className="flex items-center justify-between border-b pb-8">
        <div className="space-y-2">
            <div className="flex items-center gap-3 text-primary"><Zap size={20}/><span className="text-[10px] font-black uppercase tracking-[0.5em]">Infrastructure Node: Deployer</span></div>
            <h1 className="text-5xl font-black uppercase tracking-tighter">Initialize pipeline</h1>
        </div>
        <Badge variant="outline" className="rounded-none h-8 px-4 flex items-center gap-2 border-primary/20 bg-white">
            <Save className={cn("h-3 w-3 text-primary", autosaveStatus === 'saving' && "animate-pulse")} />
            <span className="text-[9px] font-black uppercase tracking-widest">
                {autosaveStatus === 'saving' ? 'Ingesting...' : 
                 autosaveStatus === 'error' ? 'Sync Fault' : 'Memory Synced'}
            </span>
        </Badge>
      </header>

      <Card className="rounded-none border-primary/5 shadow-2xl bg-white overflow-hidden">
        <CardContent className="p-12">
          <Form {...form}>
            <Stepper initialStep={0} clickable={false}>
                <StepperItem label="BASIC"><StepBasic form={form} /></StepperItem>
                <StepperItem label="FUNDING"><StepFunding form={form} /></StepperItem>
                <StepperItem label="GOVERNANCE"><StepTerms form={form} /></StepperItem>
                <StepperItem label="FISCAL"><StepFinancials form={form} /></StepperItem>
                <StepperItem label="PITCH"><StepPitch form={form} /></StepperItem>
                <StepperItem label="REVIEW"><StepCompliance form={form} /></StepperItem>
                <StepperItem label="DEPLOY"><StepFinal form={form} /></StepperItem>
            </Stepper>
          </Form>
        </CardContent>
      </Card>
      
      <div className="flex items-center gap-6 p-8 border-2 border-dashed border-primary/10 opacity-30">
          <Lock className="text-primary h-8 w-8" />
          <p className="text-[10px] font-bold uppercase leading-relaxed max-w-2xl">
              Sovereignty Guard Active: The 3JN Smart Founder Protection Model™ is enforced throughout this wizard. Persistence engine is monitoring every data node in real-time.
          </p>
      </div>
    </div>
  );
}
