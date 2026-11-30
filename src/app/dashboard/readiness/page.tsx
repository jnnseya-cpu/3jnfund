
'use client';

import { Alert, AlertDescription } from '@/components/ui/alert';
import { AlertCircle } from 'lucide-react';
import { useState, useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Loader2, TrendingUp, CheckCircle2, ShieldCheck, Zap, Bot, Lock, AlertTriangle, Scale, Target, User, Landmark, Globe, XCircle, Save } from 'lucide-react';
import { countries } from '@/lib/countries';
import { Progress } from '@/components/ui/progress';
import { useAcuGate } from '@/hooks/use-acu-gate';
import { useToast } from '@/hooks/use-toast';
import { projectCategories } from '@/lib/data';
import { Badge } from '@/components/ui/badge';
import { useAutosave } from '@/hooks/use-autosave';
import { cn } from '@/lib/utils';
import { callAiGateway } from '@/lib/api-frontend-services';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogFooter, DialogClose } from '@/components/ui/dialog';
import { Separator } from '@/components/ui/separator';

/**
 * @fileOverview INSTITUTIONAL LOCKED MODULE: AI Readiness Assessment.
 * Protocol: Institutional Diligence Agent V60.
 * Mandatory: ACU Monetization via Centralized AI Gateway.
 * Remediated: Closed SelectContent tags.
 */

const ACU_COST = 50;

const formSchema = z.object({
    sector: z.string().min(2, { message: 'Sector is required.' }),
    location: z.string().min(2, { message: 'Location is required.' }),
    stage: z.string().min(2, { message: 'Stage is required.' }),
    fundingType: z.enum(['Equity', 'Royalty', 'Hybrid']),
    targetAmount: z.coerce.number().min(10, 'Target must be at least 10 nodes.'),
    description: z.string().min(50, 'Please provide technical telemetry (min 50).'),
});

type ReadinessResult = {
    competitivenessScore: number;
    successScore: number;
    summary: string;
    improvementPlan: string[];
};

export default function ReadinessPage() {
  const [assessment, setAssessment] = useState<ReadinessResult | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isConfirmOpen, setIsConfirmOpen] = useState(false);
  const [pendingValues, setPendingValues] = useState<z.infer<typeof formSchema> | null>(null);
  const { checkAccess, balance, redirectToTopup } = useAcuGate();
  const { toast } = useToast();

  const form = useForm<z.infer<typeof formSchema>>({
    resolver: zodResolver(formSchema),
    defaultValues: { sector: '', location: '', stage: 'Seed / Validation', fundingType: 'Equity', targetAmount: 1000, description: '' },
  });

  const { debouncedSave } = useAutosave({
    collection: 'ai_strategic_outputs',
    docId: 'latest_readiness_assessment',
  });

  const onSubmit = (values: z.infer<typeof formSchema>) => {
    if (!checkAccess(ACU_COST, "AI Investment Readiness Assessment")) {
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
    setAssessment(null);
    try {
      const response = await callAiGateway({
          feature: "PROJECT_READINESS",
          prompt: "",
          context: pendingValues
      });
      
      const parsed = JSON.parse(response.result);
      setAssessment(parsed);
      debouncedSave({ input: pendingValues, result: parsed });

      toast({ title: 'Diligence Run Complete', description: `Charged ${response.acuCharged} ACU. Remaining Balance: ${balance - response.acuCharged}` });
    } catch (error: any) {
      toast({ variant: 'destructive', title: 'Agent Error', description: error.message });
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
                    <ShieldCheck className="w-4 h-4 text-primary" /> Diligence Agent
                </CardTitle>
                <Lock className="h-3 w-3 text-muted-foreground opacity-30" />
            </div>
            <CardDescription className="text-[10px] font-bold uppercase opacity-60">SCORE ASSET NODE READINESS</CardDescription>
          </CardHeader>
          <CardContent className="pt-8">
            <Form {...form}>
              <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
                <FormField control={form.control} name="sector" render={({ field }) => (<FormItem><FormLabel className="text-[10px] font-black uppercase">Sector</FormLabel><Select onValueChange={field.onChange} value={field.value}><FormControl><SelectTrigger className="rounded-none h-11 border-2"><SelectValue placeholder="Focus Node" /></SelectTrigger></FormControl><SelectContent>{projectCategories.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent></Select></FormItem>)} />
                <FormField control={form.control} name="location" render={({ field }) => (<FormItem><FormLabel className="text-[10px] font-black uppercase">Jurisdiction</FormLabel><Select onValueChange={field.onChange} value={field.value}><FormControl><SelectTrigger className="rounded-none h-11 border-2"><SelectValue placeholder="Jurisdiction" /></SelectTrigger></FormControl><SelectContent>{countries.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent></Select></FormItem>)} />
                <FormField control={form.control} name="targetAmount" render={({ field }) => (<FormItem><FormLabel className="text-[10px] font-black uppercase">Target Node</FormLabel><FormControl><Input type="number" {...field} className="rounded-none h-11 border-2 font-black" /></FormControl></FormItem>)} />
                <FormField control={form.control} name="description" render={({ field }) => (<FormItem><FormLabel className="text-[10px] font-black uppercase">Technical Telemetry</FormLabel><FormControl><Textarea rows={6} {...field} className="rounded-none border-2" /></FormControl></FormItem>)} />
                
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
                            {isLoading ? <Loader2 className="mr-2 animate-spin h-4 w-4" /> : 'Authorize Diligence Run'}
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
                <p className="text-[10px] font-black uppercase tracking-[0.3em] text-primary">Orchestrating agentic compliance scan...</p>
            </div>
        )}
        {assessment && (
            <div className="space-y-10">
                <div className="grid grid-cols-2 gap-6">
                    {[
                        { label: 'Market Node', score: assessment.competitivenessScore, icon: Globe },
                        { label: 'Success Prediction', score: assessment.successScore, icon: Target },
                    ].map((item, i) => (
                        <Card key={i} className="rounded-none border-none shadow-2xl bg-[#020617] text-white p-6 flex flex-col justify-center text-center space-y-4">
                            <p className="text-[8px] font-black uppercase tracking-[0.4em] opacity-40">{item.label}</p>
                            <div className="text-3xl font-black tracking-tighter text-primary">{item.score}/10</div>
                            <Progress value={item.score * 10} className="h-0.5 rounded-none bg-white/5" indicatorClassName="bg-primary" />
                        </Card>
                    ))}
                </div>

                <Card className="rounded-none border-primary/10 bg-white p-10 space-y-6 shadow-xl">
                    <h4 className="text-[10px] font-black uppercase tracking-[0.3em] text-primary flex items-center gap-2"><Bot size={16}/> Intelligence Recommendation</h4>
                    <p className="text-sm font-bold uppercase leading-loose text-foreground/80 italic">"{assessment.summary}"</p>
                </Card>

                 <Card className="rounded-none border-primary/10 bg-white p-10 shadow-xl overflow-hidden relative">
                    <div className="absolute top-0 right-0 p-2 opacity-5"><TrendingUp size={100}/></div>
                    <h4 className="text-[10px] font-black uppercase tracking-[0.3em] text-primary mb-8 flex items-center gap-2"><CheckCircle2 size={16}/> Strategic improvement checklist</h4>
                    <div className="space-y-6">
                        {assessment.improvementPlan.map((step, i) => (
                            <div key={i} className="flex items-start gap-6 border-b border-primary/5 pb-6 last:border-0 last:pb-0">
                                <span className="text-2xl font-black text-primary font-mono opacity-20">0{i+1}</span>
                                <p className="text-xs font-bold uppercase tracking-tight leading-relaxed">{step}</p>
                            </div>
                        ))}
                    </div>
                </Card>
            </div>
        )}
        {!isLoading && !assessment && (
            <div className="flex flex-col items-center justify-center h-96 border-2 border-dashed border-primary/10 opacity-30">
                <ShieldCheck size={48} className="mb-4 text-primary" />
                <p className="text-[10px] font-black uppercase tracking-[0.2em]">Awaiting technical specification</p>
            </div>
        )}
      </div>

      <Dialog open={isConfirmOpen} onOpenChange={setIsConfirmOpen}>
        <DialogContent className="rounded-none border-2 border-primary/20 shadow-2xl max-w-sm">
            <DialogHeader className="space-y-4">
                <div className="h-12 w-12 rounded-full bg-primary/10 flex items-center justify-center mx-auto"><Bot className="text-primary h-6 w-6" /></div>
                <DialogTitle className="text-center font-black uppercase tracking-widest text-sm">Authorize Diligence Run</DialogTitle>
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
