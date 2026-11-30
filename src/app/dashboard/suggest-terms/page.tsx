
'use client';

import { Alert, AlertDescription } from '@/components/ui/alert';
import { useState, useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Textarea } from '@/components/ui/textarea';
import { Input } from '@/components/ui/input';
import { Loader2, Zap, Scale, Target, Bot, Info, ShieldCheck, PieChart, Users, Landmark, Lock, AlertCircle } from 'lucide-react';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { countries } from '@/lib/countries';
import { useAcuGate } from '@/hooks/use-acu-gate';
import { useToast } from '@/hooks/use-toast';
import { projectCategories } from '@/lib/data';
import { Badge } from '@/components/ui/badge';
import { useAutosave } from '@/hooks/use-autosave';
import { Separator } from '@/components/ui/separator';
import { formatCurrency } from '@/lib/utils';
import { callAiGateway } from '@/lib/api-frontend-services';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogFooter, DialogClose } from '@/components/ui/dialog';

/**
 * @fileOverview INSTITUTIONAL LOCKED MODULE: AI Funding Terms.
 * Protocol: Strategic Commercial Agent V60.
 * Mandatory: ACU Monetization via Centralized AI Gateway.
 * Remediated: Closed SelectContent tags.
 */

const ACU_COST = 15;

const formSchema = z.object({
  sector: z.string().min(2, { message: 'Sector is required.' }),
  location: z.string().min(2, { message: 'Jurisdiction is required.' }),
  targetAmount: z.coerce.number().min(10, 'Target must be at least 10 nodes.'),
  projectDescription: z.string().min(50, { message: 'Detailed telemetry required (min 50).' }),
});

type TermsResult = {
    equityPct: number;
    profitSharePct: number;
    founderControl: number;
    investorPool: number;
    singleCap: number;
    minEntry: number;
    successFee: number;
    processingFee: number;
    ownershipSimulation: string;
    dilutionImpact: string;
    reasoning: string;
};

export default function SuggestTermsPage() {
  const [terms, setTerms] = useState<TermsResult | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isConfirmOpen, setIsConfirmOpen] = useState(false);
  const [pendingValues, setPendingValues] = useState<z.infer<typeof formSchema> | null>(null);
  const { checkAccess, balance, redirectToTopup } = useAcuGate();
  const { toast } = useToast();

  const form = useForm<z.infer<typeof formSchema>>({
    resolver: zodResolver(formSchema),
    defaultValues: { sector: '', location: '', targetAmount: 1000, projectDescription: '' },
  });

  const { debouncedSave } = useAutosave({
    collection: 'ai_strategic_outputs',
    docId: 'latest_funding_terms',
  });

  const onSubmit = (values: z.infer<typeof formSchema>) => {
    if (!checkAccess(ACU_COST, "AI Funding Terms Generation")) {
        setPendingValues(values);
        return;
    }
    setPendingValues(values);
    setIsConfirmOpen(true);
  };

  const handleAuthorizeExecution = async () => {
    if (!pendingValues) return;
    setIsConfirmOpen(false);
    setIsLoading(true);
    setTerms(null);
    try {
      const response = await callAiGateway({
          feature: "SUGGEST_TERMS",
          prompt: "",
          context: pendingValues
      });
      
      const parsed = JSON.parse(response.result);
      setTerms(parsed);
      debouncedSave({ input: pendingValues, result: parsed });

      toast({ title: 'Terms Node Finalized', description: `Charged ${response.acuCharged} ACU. Remaining Balance: ${balance - response.acuCharged}` });
    } catch (error: any) {
      toast({ variant: 'destructive', title: 'Gateway Fault', description: error.message });
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="grid gap-10 lg:grid-cols-4">
      <div className="lg:col-span-1">
        <Card className="rounded-none border-2 border-primary/10 shadow-2xl bg-white">
          <CardHeader className="bg-secondary/10 border-b">
            <div className="flex items-center justify-between">
                <CardTitle className="text-xs font-black uppercase tracking-[0.3em] flex items-center gap-2">
                    <Scale className="w-4 h-4 text-primary" /> Strategy Agent
                </CardTitle>
                <Lock className="h-3 w-3 text-muted-foreground opacity-30" />
            </div>
            <CardDescription className="text-[10px] font-bold uppercase opacity-60">OPTIMIZE FUNDING ARCHITECTURE</CardDescription>
          </CardHeader>
          <CardContent className="pt-8">
            <Form {...form}>
              <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
                <FormField control={form.control} name="sector" render={({ field }) => (
                    <FormItem><FormLabel className="text-[10px] font-black uppercase">Sector focus</FormLabel><Select onValueChange={field.onChange} value={field.value}><FormControl><SelectTrigger className="rounded-none h-11 border-2"><SelectValue placeholder="Focus Node" /></SelectTrigger></FormControl><SelectContent>{projectCategories.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent></Select></FormItem>
                )} />
                <FormField control={form.control} name="location" render={({ field }) => (
                    <FormItem><FormLabel className="text-[10px] font-black uppercase">Jurisdiction</FormLabel><Select onValueChange={field.onChange} value={field.value}><FormControl><SelectTrigger className="rounded-none h-11 border-2"><SelectValue placeholder="Jurisdiction" /></SelectTrigger></FormControl><SelectContent>{countries.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent></Select></FormItem>
                )} />
                <FormField control={form.control} name="targetAmount" render={({ field }) => (
                    <FormItem><FormLabel className="text-[10px] font-black uppercase">Target Node</FormLabel><FormControl><Input type="number" {...field} className="rounded-none h-11 border-2 font-black" /></FormControl></FormItem>
                )} />
                <FormField control={form.control} name="projectDescription" render={({ field }) => (
                    <FormItem><FormLabel className="text-[10px] font-black uppercase">Asset specification</FormLabel><FormControl><Textarea rows={6} {...field} className="rounded-none border-2 text-xs" /></FormControl></FormItem>
                )} />
                
                <div className="pt-6 border-t border-primary/5">
                    <div className="flex justify-between items-center mb-6">
                        <span className="text-[10px] font-black uppercase tracking-widest text-primary flex items-center gap-1"><Zap size={12}/> Monetisation Node</span>
                        <Badge className="font-mono text-[10px] rounded-none">{ACU_COST} ACU</Badge>
                    </div>
                    {balance < ACU_COST ? (
                        <div className="space-y-4">
                            <Alert variant="destructive" className="rounded-none py-2 px-3">
                                <AlertCircle className="h-3 w-3" />
                                <AlertDescription className="text-[9px] font-bold uppercase">Insufficient credits</AlertDescription>
                            </Alert>
                            <Button type="button" onClick={redirectToTopup} className="w-full h-12 bg-accent text-white rounded-none font-black text-xs uppercase tracking-widest shadow-xl">
                                Re-Capitalise Node
                            </Button>
                        </div>
                    ) : (
                        <Button type="submit" disabled={isLoading} className="w-full h-12 rounded-none bg-primary text-white font-black text-xs uppercase tracking-widest shadow-xl shadow-primary/20">
                            {isLoading ? <Loader2 className="mr-2 animate-spin h-4 w-4" /> : 'Run Strategy Cycle'}
                        </Button>
                    )}
                </div>
              </form>
            </Form>
          </CardContent>
        </Card>
      </div>

      <div className="lg:col-span-3">
        {isLoading && (
            <div className="flex flex-col items-center justify-center h-96 space-y-6 text-center">
                <Loader2 className="h-12 w-12 animate-spin text-primary opacity-50" />
                <p className="text-[10px] font-black uppercase tracking-[0.3em] text-primary">Calculating optimal jurisdictional capital nodes...</p>
            </div>
        )}
        {terms && (
          <div className="space-y-10">
            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
                <Card className="rounded-none border-none shadow-2xl bg-[#020617] text-white p-6 flex flex-col justify-center">
                    <p className="text-[8px] font-black uppercase tracking-[0.4em] opacity-40 mb-3 text-primary">Founder Node</p>
                    <div className="text-2xl font-black tracking-tighter">{terms.founderControl}% Control</div>
                </Card>
                <Card className="rounded-none border-none shadow-2xl bg-white p-6 flex flex-col justify-center border-primary/10">
                    <p className="text-[8px] font-black uppercase tracking-[0.3em] opacity-40 mb-3">Equity Pool</p>
                    <div className="text-2xl font-black tracking-tighter text-primary">{terms.equityPct}% Alpha</div>
                </Card>
                <Card className="rounded-none border-none shadow-2xl bg-white p-6 flex flex-col justify-center border-primary/10">
                    <p className="text-[8px] font-black uppercase tracking-[0.3em] opacity-40 mb-3">Single Cap</p>
                    <div className="text-2xl font-black tracking-tighter text-primary">{terms.singleCap}% Node</div>
                </Card>
                <Card className="rounded-none border-none shadow-2xl bg-white p-6 flex flex-col justify-center border-primary/10">
                    <p className="text-[8px] font-black uppercase tracking-[0.3em] opacity-40 mb-3">Min Entry</p>
                    <div className="text-2xl font-black tracking-tighter text-primary">{terms.minEntry}% Pool</div>
                </Card>
            </div>

            <div className="grid md:grid-cols-2 gap-8">
                 <Card className="rounded-none border-primary/10 bg-white p-10 space-y-6 shadow-xl relative overflow-hidden">
                    <h4 className="text-[10px] font-black uppercase tracking-[0.3em] text-primary flex items-center gap-2"><PieChart size={18}/> Ownership Simulation</h4>
                    <p className="text-sm font-bold uppercase leading-loose text-foreground/80 italic">"{terms.ownershipSimulation}"</p>
                    <Separator />
                    <p className="text-[9px] font-bold uppercase opacity-60 leading-relaxed text-muted-foreground">Dilution Impact: {terms.dilutionImpact}</p>
                </Card>

                <Card className="rounded-none border-primary/10 bg-white p-10 space-y-6 shadow-xl relative overflow-hidden">
                    <h4 className="text-[10px] font-black uppercase tracking-[0.3em] text-primary flex items-center gap-2"><Landmark size={18}/> Institutional Fee Nodes</h4>
                    <div className="space-y-4">
                        <div className="flex justify-between items-center border-b pb-2">
                            <span className="text-[10px] font-black uppercase opacity-40">Owner Success Fee (5%)</span>
                            <span className="text-sm font-black text-primary">£{terms.successFee.toLocaleString()}</span>
                        </div>
                        <div className="flex justify-between items-center border-b pb-2">
                            <span className="text-[10px] font-black uppercase opacity-40">Investor Fee (2% node)</span>
                            <span className="text-sm font-black">Reflects at point of transit</span>
                        </div>
                    </div>
                </Card>
            </div>

            <Card className="rounded-none border-primary/10 bg-white p-10 space-y-6 shadow-xl relative overflow-hidden">
                <div className="scanning-line absolute inset-0 opacity-5 pointer-events-none"></div>
                <h4 className="text-[10px] font-black uppercase tracking-[0.3em] text-primary flex items-center gap-2"><Bot size={18}/> Strategic reasoning</h4>
                <div className="p-8 bg-slate-50 border-l-4 border-l-primary italic">
                    <p className="text-sm font-bold leading-loose uppercase tracking-tight opacity-70">"{terms.reasoning}"</p>
                </div>
            </Card>

            <div className="p-8 border-2 border-dashed border-primary/20 flex items-center gap-6">
                <ShieldCheck className="text-primary h-10 w-10 shrink-0 opacity-40" />
                <p className="text-[10px] font-bold uppercase leading-relaxed text-muted-foreground">Sovereignty Guard Active: These terms enforce the 3JN Smart Founder Protection Model™ (51% Retained Control). Automated Diligence Active.</p>
            </div>
          </div>
        )}
        {!isLoading && !terms && (
            <div className="flex flex-col items-center justify-center h-96 border-2 border-dashed border-primary/10 opacity-30">
                <Scale size={48} className="mb-4 text-primary" />
                <p className="text-[10px] font-black uppercase tracking-[0.2em]">Awaiting strategic parameters</p>
            </div>
        )}
      </div>

      <Dialog open={isConfirmOpen} onOpenChange={setIsConfirmOpen}>
        <DialogContent className="rounded-none border-2 border-primary/20 shadow-2xl max-w-sm">
            <DialogHeader className="space-y-4">
                <div className="h-12 w-12 rounded-full bg-primary/10 flex items-center justify-center mx-auto"><Bot className="text-primary h-6 w-6" /></div>
                <DialogTitle className="text-center font-black uppercase tracking-widest text-sm">Authorize Strategy Run</DialogTitle>
                <DialogDescription className="text-center text-[10px] font-bold uppercase leading-relaxed">
                    Executing this agent run will consume a strategic capital node.
                </DialogDescription>
            </DialogHeader>
            <div className="p-6 bg-secondary/30 border-y border-primary/5 space-y-4 my-4">
                <div className="flex justify-between items-center text-[10px] font-black uppercase">
                    <span className="opacity-40">Agent Run Cost</span>
                    <span className="text-primary">{ACU_COST} ACU</span>
                </div>
                <div className="flex justify-between items-center text-[10px] font-black uppercase">
                    <span className="opacity-40">Current Balance</span>
                    <span>{balance} ACU</span>
                </div>
                <Separator className="bg-primary/10" />
                <div className="flex justify-between items-center text-[10px] font-black uppercase">
                    <span className="opacity-40">Remaining Node</span>
                    <span className="text-green-600">{balance - ACU_COST} ACU</span>
                </div>
            </div>
            <DialogFooter className="sm:justify-center gap-2">
                <DialogClose asChild><Button variant="ghost" className="rounded-none font-black uppercase text-[10px]">Decline</Button></DialogClose>
                <Button onClick={handleAuthorizeExecution} className="rounded-none bg-primary text-white font-black uppercase text-[10px] px-8">Authorize Run</Button>
            </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
