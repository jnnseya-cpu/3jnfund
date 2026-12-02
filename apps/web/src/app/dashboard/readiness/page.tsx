
'use client';

import { Alert, AlertDescription } from '@/components/ui/alert';
import { AlertCircle } from 'lucide-react';
import { useState, useEffect, useRef } from 'react';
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
import { useT } from '@/lib/i18n';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogFooter, DialogClose } from '@/components/ui/dialog';
import { Separator } from '@/components/ui/separator';
import { JourneySaved, JourneySteps, oneOf, planDescription, prefillUntouched, useFounderJourney } from '@/lib/founder-journey';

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
    fundingType: z.enum(['Equity', 'Royalty']),
    targetAmount: z.coerce.number().min(10, 'Target must be at least 10.'),
    description: z.string().min(50, 'Please provide technical analytics (min 50).'),
});

type ReadinessResult = {
    competitivenessScore: number;
    successScore: number;
    summary: string;
    improvementPlan: string[];
};

export default function ReadinessPage() {
  const t = useT();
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

  // The founder's plan: earlier steps pre-fill the fields the founder has not touched, once.
  const { journey, loaded, update } = useFounderJourney();
  const [savedToPlan, setSavedToPlan] = useState(false);
  const prefilled = useRef(false);
  useEffect(() => {
    if (!loaded || !journey || prefilled.current) return;
    prefilled.current = true;
    const b = journey.business;
    prefillUntouched(form, {
      sector: oneOf(b.sector, projectCategories),
      location: oneOf(b.location, countries),
      stage: b.stage,
      fundingType: journey.terms?.fundingType ?? b.fundingType,
      targetAmount: journey.terms?.targetAmount ?? b.targetAmount,
      description: planDescription(journey, t),
    });
  }, [loaded, journey, form, t]);

  const onSubmit = (values: z.infer<typeof formSchema>) => {
    if (!checkAccess(ACU_COST, t('AI Investment Readiness Assessment'))) {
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
      await update({
        readiness: { score: parsed?.successScore, summary: parsed?.summary, at: new Date().toISOString() },
        business: {
          sector: pendingValues.sector,
          location: pendingValues.location,
          stage: pendingValues.stage,
          fundingType: pendingValues.fundingType,
          targetAmount: Number(pendingValues.targetAmount),
          description: pendingValues.description,
        },
      }, 'Readiness check added to the plan');
      setSavedToPlan(true);

      toast({ title: t('Diligence Run Complete'), description: t('Charged {n} ACU. Remaining balance: {balance}', { n: response.acuCharged, balance: balance - response.acuCharged }) });
    } catch (error: any) {
      toast({ variant: 'destructive', title: t('Agent Error'), description: t(error.message) });
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="grid gap-10 lg:grid-cols-4">
      <div className="lg:col-span-4"><JourneySteps current="readiness" journey={journey} /></div>
      <div className="lg:col-span-1">
        <Card className="border-2 border-primary/10 shadow-2xl bg-card">
          <CardHeader className="bg-secondary/10 border-b">
            <div className="flex items-center justify-between">
                <CardTitle className="text-xs font-bold flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-primary" /> {t('Diligence Agent')}
                </CardTitle>
                <Lock className="h-3 w-3 text-muted-foreground opacity-30" />
            </div>
            <CardDescription className="text-xs font-bold opacity-60">{t('CHECK MY READINESS')}</CardDescription>
          </CardHeader>
          <CardContent className="pt-8">
            <Form {...form}>
              <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
                <FormField control={form.control} name="sector" render={({ field }) => (<FormItem><FormLabel className="text-xs font-bold">{t('Sector')}</FormLabel><Select onValueChange={field.onChange} value={field.value}><FormControl><SelectTrigger className="h-11 border-2"><SelectValue placeholder={t('Focus')} /></SelectTrigger></FormControl><SelectContent>{projectCategories.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent></Select></FormItem>)} />
                <FormField control={form.control} name="location" render={({ field }) => (<FormItem><FormLabel className="text-xs font-bold">{t('Jurisdiction')}</FormLabel><Select onValueChange={field.onChange} value={field.value}><FormControl><SelectTrigger className="h-11 border-2"><SelectValue placeholder={t('Jurisdiction')} /></SelectTrigger></FormControl><SelectContent>{countries.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent></Select></FormItem>)} />
                <FormField control={form.control} name="targetAmount" render={({ field }) => (<FormItem><FormLabel className="text-xs font-bold">{t('Target')}</FormLabel><FormControl><Input type="number" {...field} className="h-11 border-2 font-bold" /></FormControl></FormItem>)} />
                <FormField control={form.control} name="description" render={({ field }) => (<FormItem><FormLabel className="text-xs font-bold">{t('Technical Analytics')}</FormLabel><FormControl><Textarea rows={6} {...field} className="border-2" /></FormControl></FormItem>)} />
                
                <div className="pt-6 border-t border-primary/5">
                    <div className="flex justify-between items-center mb-6">
                        <span className="text-xs font-bold text-primary flex items-center gap-1"><Zap size={12}/> {t('Monetisation')}</span>
                        <Badge className="font-mono text-xs">{ACU_COST} ACU</Badge>
                    </div>
                    {balance < ACU_COST ? (
                        <div className="space-y-4">
                            <Alert variant="destructive" className="py-2 px-3">
                                <AlertCircle className="h-3 w-3" />
                                <AlertDescription className="text-xs font-bold">{t('Insufficient credits')}</AlertDescription>
                            </Alert>
                            <Button type="button" onClick={redirectToTopup} className="w-full h-12 bg-accent text-white font-bold text-xs shadow-xl">
                                {t('Re-Capitalise')}
                            </Button>
                        </div>
                    ) : (
                        <Button type="submit" disabled={isLoading} className="w-full h-12 bg-primary text-primary-foreground font-bold text-xs shadow-xl shadow-primary/20">
                            {isLoading ? <Loader2 className="mr-2 animate-spin h-4 w-4" /> : t('Authorize Diligence Run')}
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
                <p className="text-xs font-bold text-primary">{t('Checking your project...')}</p>
            </div>
        )}
        {assessment && (
            <div className="space-y-10">
                {savedToPlan && <JourneySaved current="readiness" />}
                <div className="grid grid-cols-2 gap-6">
                    {[
                        { label: 'Market', score: assessment.competitivenessScore, icon: Globe },
                        { label: 'Success Prediction', score: assessment.successScore, icon: Target },
                    ].map((item, i) => (
                        <Card key={i} className="border-none shadow-2xl bg-[#020617] text-white p-6 flex flex-col justify-center text-center space-y-4">
                            <p className="text-xs font-bold opacity-40">{t(item.label)}</p>
                            <div className="text-3xl font-bold text-primary">{item.score}/10</div>
                            <Progress value={item.score * 10} className="h-0.5 bg-white/5" indicatorClassName="bg-primary" />
                        </Card>
                    ))}
                </div>

                <Card className="border-primary/10 bg-card p-10 space-y-6 shadow-xl">
                    <h4 className="text-xs font-bold text-primary flex items-center gap-2"><Bot size={16}/> {t('AI Recommendation')}</h4>
                    <p className="text-sm font-bold leading-loose text-foreground/80 italic">"{assessment.summary}"</p>
                </Card>

                 <Card className="border-primary/10 bg-card p-10 shadow-xl overflow-hidden relative">
                    <div className="absolute top-0 right-0 p-2 opacity-5"><TrendingUp size={100}/></div>
                    <h4 className="text-xs font-bold text-primary mb-8 flex items-center gap-2"><CheckCircle2 size={16}/> {t('Improvement checklist')}</h4>
                    <div className="space-y-6">
                        {assessment.improvementPlan.map((step, i) => (
                            <div key={i} className="flex items-start gap-6 border-b border-primary/5 pb-6 last:border-0 last:pb-0">
                                <span className="text-2xl font-bold text-primary font-mono opacity-20">0{i+1}</span>
                                <p className="text-xs font-bold leading-relaxed">{step}</p>
                            </div>
                        ))}
                    </div>
                </Card>
            </div>
        )}
        {!isLoading && !assessment && (
            <div className="flex flex-col items-center justify-center h-96 border-2 border-dashed border-primary/10 opacity-30">
                <ShieldCheck size={48} className="mb-4 text-primary" />
                <p className="text-xs font-bold">{t('Awaiting technical specification')}</p>
            </div>
        )}
      </div>

      <Dialog open={isConfirmOpen} onOpenChange={setIsConfirmOpen}>
        <DialogContent className="border-2 border-primary/20 shadow-2xl max-w-sm">
            <DialogHeader className="space-y-4">
                <div className="h-12 w-12 rounded-full bg-primary/10 flex items-center justify-center mx-auto"><Bot className="text-primary h-6 w-6" /></div>
                <DialogTitle className="text-center font-bold text-sm">{t('Authorize Diligence Run')}</DialogTitle>
                <DialogDescription className="text-center text-xs font-bold leading-relaxed">
                    {t('Executing this agent run will consume a strategic capital.')}
                </DialogDescription>
            </DialogHeader>
            <div className="p-6 bg-secondary/30 border-y border-primary/5 space-y-4 my-4">
                <div className="flex justify-between items-center text-xs font-bold">
                    <span className="opacity-40">{t('Agent Run Cost')}</span>
                    <span className="text-primary">{ACU_COST} ACU</span>
                </div>
                <div className="flex justify-between items-center text-xs font-bold">
                    <span className="opacity-40">{t('Current Balance')}</span>
                    <span>{balance} ACU</span>
                </div>
                <Separator className="bg-primary/10" />
                <div className="flex justify-between items-center text-xs font-bold">
                    <span className="opacity-40">{t('Remaining')}</span>
                    <span className="text-green-600">{balance - ACU_COST} ACU</span>
                </div>
            </div>
            <DialogFooter className="sm:justify-center gap-2">
                <DialogClose asChild><Button variant="ghost" className="font-bold text-xs">{t('Decline')}</Button></DialogClose>
                <Button onClick={handleAuthorizeExecution} className="bg-primary text-primary-foreground font-bold text-xs px-8">{t('Authorize Run')}</Button>
            </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
