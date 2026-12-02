
'use client';

import { Alert, AlertDescription } from '@/components/ui/alert';
import { Separator } from '@/components/ui/separator';
import { useState, useEffect, useRef } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Loader2, Lightbulb, Target, Bot, Zap, Lock, Save, BarChart, Users, HandCoins, AlertCircle, CheckCircle2 } from 'lucide-react';
import { countries } from '@/lib/countries';
import { projectCategories } from '@/lib/data';
import { Badge } from '@/components/ui/badge';
import { useAcuGate } from '@/hooks/use-acu-gate';
import { useToast } from '@/hooks/use-toast';
import { useAutosave } from '@/hooks/use-autosave';
import { cn } from '@/lib/utils';
import { callAiGateway } from '@/lib/api-frontend-services';
import { useT } from '@/lib/i18n';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogFooter, DialogClose } from '@/components/ui/dialog';
import { JourneySaved, JourneySteps, fillEmpty, oneOf, useFounderJourney } from '@/lib/founder-journey';

/**
 * @fileOverview INSTITUTIONAL LOCKED MODULE: AI Niche Finder.
 * Protocol: Agentic Market Scouting Engine V60.
 * ENFORCED: 5-Second Autosave, ACU Monetization, Persistent intelligence storage.
 * Remediated: Closed SelectContent tags.
 */

const ACU_COST = 25;

const formSchema = z.object({
  sector: z.string().min(2, { message: 'Sector focus required.' }),
  location: z.string().min(2, { message: 'Jurisdiction required.' }),
  targetAudience: z.string().optional(),
  businessModel: z.string().optional(),
  capitalAvailable: z.coerce.number().optional(),
});

type NicheResult = {
    nicheName: string;
    competitivenessScore: number;
    successProspectScore: number;
    marketGap: string;
    targetAudience: string;
    entryBarrier: string;
    revenueModel: string;
};

export default function NicheFinderPage() {
  const t = useT();
  const [result, setResult] = useState<{ niches: NicheResult[] } | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isConfirmOpen, setIsConfirmOpen] = useState(false);
  const [pendingValues, setPendingValues] = useState<z.infer<typeof formSchema> | null>(null);
  const { checkAccess, balance, redirectToTopup } = useAcuGate();
  const { toast } = useToast();

  const form = useForm<z.infer<typeof formSchema>>({
    resolver: zodResolver(formSchema),
    defaultValues: { sector: '', location: '', targetAudience: '', businessModel: 'B2B', capitalAvailable: undefined },
  });

  const formData = useWatch({ control: form.control });
  const { debouncedSave, forceSave, status: autosaveStatus } = useAutosave({
    collection: 'aiStrategicOutputs',
    docId: 'latest_niche_finder',
    debounceMs: 5000
  });

  useEffect(() => { debouncedSave(formData); }, [formData, debouncedSave]);

  // The founder's plan: what earlier steps or tools already know pre-fills the empty fields, once.
  const { journey, loaded, update } = useFounderJourney();
  const [chosenIdea, setChosenIdea] = useState<string | null>(null);
  const prefilled = useRef(false);
  useEffect(() => {
    if (!loaded || !journey || prefilled.current) return;
    prefilled.current = true;
    const b = journey.business;
    form.reset(fillEmpty(form.getValues(), {
      sector: oneOf(b.sector, projectCategories),
      location: oneOf(b.location, countries),
      targetAudience: b.targetAudience,
      businessModel: b.businessModel,
      capitalAvailable: b.targetAmount,
    }));
  }, [loaded, journey, form]);

  /** Saves the niche the founder picked to the plan, so the next tools start from it. */
  const handleUseIdea = async (niche: NicheResult) => {
    const values = pendingValues ?? form.getValues();
    const description = [
      `${niche.nicheName}: ${niche.marketGap}`,
      `${t('Target Audience')}: ${niche.targetAudience}`,
      t('Revenue: {model}', { model: niche.revenueModel }),
      `${t('Entry Barrier')}: ${niche.entryBarrier}`,
    ].join('\n');
    await update({
      idea: { name: niche.nicheName, summary: niche.marketGap, at: new Date().toISOString() },
      business: {
        title: niche.nicheName,
        sector: values.sector || undefined,
        location: values.location || undefined,
        description,
        targetAudience: niche.targetAudience,
        businessModel: niche.revenueModel,
        ...(values.capitalAvailable ? { targetAmount: Number(values.capitalAvailable) } : {}),
      },
    }, 'Picked an idea in the Niche finder');
    setChosenIdea(niche.nicheName);
    toast({ title: t('Saved to your plan: {name}', { name: niche.nicheName }) });
  };
  const pickedIdea = chosenIdea ?? journey?.idea?.name ?? null;

  const onSubmit = (values: z.infer<typeof formSchema>) => {
    if (!checkAccess(ACU_COST, t('AI Niche Finder Scouting'))) {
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
    setResult(null);
    try {
      const response = await callAiGateway({
          feature: "NICHE_FINDER",
          prompt: "",
          context: pendingValues
      });
      
      const parsed = JSON.parse(response.result);
      setResult(parsed);
      
      await forceSave({ input: pendingValues, result: parsed }, "Agent scouting cycle finalized");
      
      toast({ title: t('Discovery Finalized'), description: t('Charged {n} ACU. Remaining balance: {balance}', { n: response.acuCharged, balance: balance - response.acuCharged }) });
    } catch (error: any) {
      toast({ variant: 'destructive', title: t('Gateway Fault'), description: t(error.message) });
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="grid gap-10 lg:grid-cols-4 items-start">
      <div className="lg:col-span-4"><JourneySteps current="idea" journey={journey} /></div>
      <div className="lg:col-span-1 space-y-6">
        <Card className="border-2 border-primary/10 shadow-2xl bg-card">
          <CardHeader className="bg-secondary/10 border-b">
            <div className="flex items-center justify-between">
                <CardTitle className="text-xs font-bold flex items-center gap-2">
                    <Target className="w-4 h-4 text-primary" /> {t('Discovery Agent')}
                </CardTitle>
                <Lock className="h-3 w-3 text-muted-foreground opacity-30" />
            </div>
            <div className="flex items-center justify-between mt-2">
                <CardDescription className="text-xs font-bold opacity-60">{t('LOCKED MODULE')}</CardDescription>
                <Badge variant="outline" className="h-5 px-2 border-primary/20 bg-card">
                    <Save className={cn("h-2.5 w-2.5 mr-1.5 text-primary", autosaveStatus === 'saving' && "animate-pulse")} />
                    <span className="text-xs font-bold">{autosaveStatus === 'saving' ? t('Syncing') : t('Synced')}</span>
                </Badge>
            </div>
          </CardHeader>
          <CardContent className="pt-8">
            <Form {...form}>
              <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
                <FormField control={form.control} name="sector" render={({ field }) => (
                    <FormItem><FormLabel className="text-xs font-bold">{t('Sector focus')}</FormLabel><Select onValueChange={field.onChange} value={field.value}><FormControl><SelectTrigger className="h-12 border-2"><SelectValue placeholder={t('Focus')} /></SelectTrigger></FormControl><SelectContent>{projectCategories.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent></Select></FormItem>
                )} />
                 <FormField control={form.control} name="location" render={({ field }) => (
                    <FormItem><FormLabel className="text-xs font-bold">{t('Jurisdiction')}</FormLabel><Select onValueChange={field.onChange} value={field.value}><FormControl><SelectTrigger className="h-12 border-2"><SelectValue placeholder={t('Country')} /></SelectTrigger></FormControl><SelectContent>{countries.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent></Select></FormItem>
                )} />
                <FormField control={form.control} name="capitalAvailable" render={({ field }) => (
                    <FormItem><FormLabel className="text-xs font-bold">{t('Capital (Optional)')}</FormLabel><FormControl><Input type="number" placeholder={t('e.g., 50000')} {...field} value={field.value ?? ''} className="h-12 border-2" /></FormControl></FormItem>
                )} />
                <div className="pt-6 border-t border-primary/5">
                    <div className="flex justify-between items-center mb-6">
                        <span className="text-xs font-bold text-primary flex items-center gap-1"><Zap size={12}/> {t('Monetisation')}</span>
                        <Badge className="font-mono text-xs">{t('{n} ACU NODE', { n: ACU_COST })}</Badge>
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
                            {isLoading ? <Loader2 className="mr-2 animate-spin h-4 w-4" /> : t('Run Scouting Cycle')}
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
                <p className="text-xs font-bold text-primary">{t('Scanning global jurisdictional analytics...')}</p>
            </div>
        )}
        {result && (
            <div className="space-y-12">
                <div className="grid gap-8 md:grid-cols-2">
                    {result.niches.map((niche, index) => (
                        <Card key={index} className="border-2 border-primary/5 hover:border-primary/20 transition-all shadow-xl bg-card flex flex-col">
                            <CardHeader className="bg-secondary/5 border-b py-6">
                                <div className="flex justify-between items-start">
                                    <span className="text-4xl font-bold text-primary opacity-20">{index + 1}</span>
                                    <Badge className="bg-primary text-primary-foreground text-xs font-bold h-5">{t('OPPORTUNITY')}</Badge>
                                </div>
                                <CardTitle className="text-xl font-bold mt-4">{niche.nicheName}</CardTitle>
                                <CardDescription className="text-xs font-bold text-primary mt-2">{t('Revenue: {model}', { model: niche.revenueModel })}</CardDescription>
                            </CardHeader>
                            <CardContent className="p-8 space-y-8">
                                <div className="grid grid-cols-2 gap-6">
                                    <div><p className="text-xs font-bold opacity-40 mb-1">{t('Success')}</p><p className="text-xs font-bold">{niche.successProspectScore}/10</p></div>
                                    <div><p className="text-xs font-bold opacity-40 mb-1">{t('Competition')}</p><p className="text-xs font-bold">{niche.competitivenessScore}/10</p></div>
                                </div>
                                <div className="space-y-4 border-t border-primary/5 pt-6">
                                    <div className="flex items-start gap-4">
                                        <BarChart className="h-4 w-4 text-primary shrink-0" />
                                        <div><p className="text-xs font-bold opacity-40 mb-1">{t('Market Gap')}</p><p className="text-xs font-bold leading-relaxed">{niche.marketGap}</p></div>
                                    </div>
                                    <div className="flex items-start gap-4">
                                        <Users className="h-4 w-4 text-primary shrink-0" />
                                        <div><p className="text-xs font-bold opacity-40 mb-1">{t('Target Audience')}</p><p className="text-xs font-bold">{niche.targetAudience}</p></div>
                                    </div>
                                    <div className="flex items-start gap-4">
                                        <HandCoins className="h-4 w-4 text-primary shrink-0" />
                                        <div><p className="text-xs font-bold opacity-40 mb-1">{t('Entry Barrier')}</p><p className="text-xs font-bold">{niche.entryBarrier}</p></div>
                                    </div>
                                </div>
                            </CardContent>
                            <CardFooter className="mt-auto border-t border-primary/5 p-6">
                                {pickedIdea === niche.nicheName ? (
                                    <p className="flex items-center gap-2 text-xs font-bold text-green-600"><CheckCircle2 className="h-4 w-4" /> {t('Idea saved')}</p>
                                ) : (
                                    <Button type="button" onClick={() => handleUseIdea(niche)} className="w-full h-11 font-bold text-xs">{t('Use this idea')}</Button>
                                )}
                            </CardFooter>
                        </Card>
                    ))}
                </div>
                {chosenIdea && <JourneySaved current="idea" message={t('Saved to your plan: {name}', { name: chosenIdea })} />}
            </div>
        )}
        {!isLoading && !result && (
            <div className="flex flex-col items-center justify-center h-96 border-2 border-dashed border-primary/10 opacity-30">
                <Lightbulb size={48} className="mb-4 text-primary" />
                <p className="text-xs font-bold">{t('Awaiting scouting parameters')}</p>
            </div>
        )}
      </div>

      <Dialog open={isConfirmOpen} onOpenChange={setIsConfirmOpen}>
        <DialogContent className="border-2 border-primary/20 shadow-2xl max-w-sm">
            <DialogHeader className="space-y-4">
                <div className="h-12 w-12 rounded-full bg-primary/10 flex items-center justify-center mx-auto"><Bot className="text-primary h-6 w-6" /></div>
                <DialogTitle className="text-center font-bold text-sm">{t('Authorize Niche Scouting')}</DialogTitle>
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
