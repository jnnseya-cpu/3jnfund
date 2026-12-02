
'use client';

import { Alert, AlertDescription } from '@/components/ui/alert';
import { useState, useEffect, useRef } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Loader2, Zap, Target, Bot, AlertTriangle, FileText, Lock, MessageSquare, Mail, Share2, Save, AlertCircle } from 'lucide-react';
import { countries } from '@/lib/countries';
import { useToast } from '@/hooks/use-toast';
import { projectCategories } from '@/lib/data';
import { useAcuGate } from '@/hooks/use-acu-gate';
import { useAutosave } from '@/hooks/use-autosave';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Separator } from '@/components/ui/separator';
import { callAiGateway } from '@/lib/api-frontend-services';
import { useT } from '@/lib/i18n';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogFooter, DialogClose } from '@/components/ui/dialog';
import { JourneySaved, JourneySteps, oneOf, planDescription, prefillUntouched, useFounderJourney, type FounderJourney } from '@/lib/founder-journey';

/**
 * @fileOverview INSTITUTIONAL LOCKED MODULE: AI Campaign Pitch Generation.
 * Protocol: Agentic Copywriting Engine V60.
 * Mandatory: ACU Monetization via Centralized AI Gateway.
 * Remediated: Closed SelectContent tags.
 */

const ACU_COST = 75;

const formSchema = z.object({
  industry: z.string().min(2, { message: 'Industry Focus Required.' }),
  country: z.string().min(2, { message: 'Jurisdiction Required.' }),
  projectDescription: z.string().min(50, { message: 'Project description must exceed 50.' }),
  tone: z.enum(['persuasive', 'neutral', 'conservative']).default('persuasive'),
});

type PitchResult = {
    title: string;
    summary: string;
    story: string;
    problem: string;
    solution: string;
    market: string;
    funds: string;
    offer: string;
    risk: string;
    social: {
        caption: string;
        whatsapp: string;
        email: string;
        linkedin: string;
    };
    faq: { q: string, a: string }[];
    cta: string;
};

const str = (v: unknown) => (typeof v === 'string' ? v.trim() : '');

/** The first sentence of a text, at most 120 characters: used as a headline when the AI gives none. */
function firstSentence(text: string) {
  const s = (text.match(/^[\s\S]*?[.!?](?=\s|$)/)?.[0] ?? text).trim();
  return s.length > 120 ? `${s.slice(0, 117).replace(/\s+\S*$/, '')}…` : s;
}

/** The "Risks" section of a long pitch, if it has one (a heading line containing "risk"). */
function riskSection(text: string) {
  const lines = text.split('\n');
  const start = lines.findIndex((l) => /^\s*(#+|\*\*)?\s*[^\n]{0,30}\brisks?\b/i.test(l) && l.trim().length < 60);
  if (start < 0) return '';
  const rest = lines.slice(start + 1);
  const end = rest.findIndex((l) => /^\s*(#+\s|\*\*[^*]+\*\*\s*$)/.test(l));
  return (end < 0 ? rest : rest.slice(0, end)).join('\n').trim();
}

/**
 * Fills the fields this page shows, whichever shape the AI's answer has: the full campaign pack
 * (title, summary, story, social, faq...) or (current answers) a short and a long pitch.
 */
function normalisePitch(raw: any): PitchResult {
  const short = str(raw?.summary) || str(raw?.shortPitch);
  const long = str(raw?.story) || str(raw?.longPitch);
  return {
    title: str(raw?.title) || str(raw?.headline) || firstSentence(short),
    summary: short,
    story: long,
    problem: str(raw?.problem),
    solution: str(raw?.solution),
    market: str(raw?.market),
    funds: str(raw?.funds),
    offer: str(raw?.offer),
    risk: str(raw?.risk) || riskSection(long),
    social: { caption: str(raw?.social?.caption), whatsapp: str(raw?.social?.whatsapp), email: str(raw?.social?.email), linkedin: str(raw?.social?.linkedin) },
    faq: Array.isArray(raw?.faq) ? raw.faq.filter((f: any) => f && (f.q || f.a)).map((f: any) => ({ q: str(f.q), a: str(f.a) })) : [],
    cta: str(raw?.cta),
  };
}

/** The pitch as the plan keeps it, ready for "Start a raise". */
function pitchForPlan(r: PitchResult, t: (text: string, vars?: Record<string, string | number>) => string): NonNullable<FounderJourney['pitch']> {
  return {
    headline: r.title || undefined,
    shortPitch: r.summary || undefined,
    fullPitch: [r.story, r.problem, r.solution, r.market, r.offer].filter(Boolean).join('\n\n') || undefined,
    investorFaq: r.faq.map((f) => `${t('Q: {q}', { q: f.q })}\n${t('A: {a}', { a: f.a })}`).join('\n\n') || undefined,
    riskNote: r.risk || undefined,
    at: new Date().toISOString(),
  };
}

export default function CreateCampaignPage() {
  const t = useT();
  const [result, setResult] = useState<PitchResult | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isConfirmOpen, setIsConfirmOpen] = useState(false);
  const [pendingValues, setPendingValues] = useState<z.infer<typeof formSchema> | null>(null);
  const { toast } = useToast();
  const { checkAccess, balance, redirectToTopup } = useAcuGate();

  const form = useForm<z.infer<typeof formSchema>>({
    resolver: zodResolver(formSchema),
    defaultValues: { industry: '', country: '', projectDescription: '', tone: 'persuasive' },
  });

  const { debouncedSave } = useAutosave({
    collection: 'ai_strategic_outputs',
    docId: 'latest_campaign_pitch',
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
      industry: oneOf(b.sector, projectCategories),
      country: oneOf(b.location, countries),
      projectDescription: planDescription(journey, t, { terms: true, readiness: true }),
    });
  }, [loaded, journey, form, t]);

  const onSubmit = (values: z.infer<typeof formSchema>) => {
    if (!checkAccess(ACU_COST, t('AI Campaign Pitch Generation'))) {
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
          feature: "PITCH_GENERATION",
          prompt: "",
          context: pendingValues
      });
      
      const parsed = JSON.parse(response.result);
      const normalised = normalisePitch(parsed);
      setResult(normalised);
      debouncedSave({ input: pendingValues, result: parsed });
      await update({ pitch: pitchForPlan(normalised, t) }, 'Campaign pitch added to the plan');
      setSavedToPlan(true);

      toast({
        title: t('Pitch Infrastructure Deployed'),
        description: t('Agent Run Successful. Charged {n} ACU. Remaining balance: {balance}', { n: response.acuCharged, balance: balance - response.acuCharged }),
      });
    } catch (error: any) {
      toast({
        variant: 'destructive',
        title: t('Gateway Fault'),
        description: t(error.message),
      });
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="grid gap-10 lg:grid-cols-4 items-start">
      <div className="lg:col-span-4"><JourneySteps current="pitch" journey={journey} /></div>
      <div className="lg:col-span-1 space-y-6">
        <Card className="border-2 border-primary/20 shadow-2xl bg-card">
          <CardHeader className="bg-secondary/10 border-b">
            <div className="flex items-center justify-between">
                <CardTitle className="text-xs font-bold flex items-center gap-2">
                    <Target className="w-4 h-4 text-primary" /> {t('Strategist Agent')}
                </CardTitle>
                <Lock className="h-3 w-3 text-muted-foreground opacity-30" />
            </div>
            <CardDescription className="text-xs font-bold opacity-60">{t('LOCKED INSTITUTIONAL MODULE')}</CardDescription>
          </CardHeader>
          <CardContent className="pt-8">
            <Form {...form}>
              <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
                <FormField control={form.control} name="industry" render={({ field }) => (
                    <FormItem><FormLabel className="text-xs font-bold">{t('Sector focus')}</FormLabel><Select onValueChange={field.onChange} value={field.value}><FormControl><SelectTrigger className="h-12 border-2"><SelectValue placeholder={t('Focus')} /></SelectTrigger></FormControl><SelectContent>{projectCategories.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent></Select></FormItem>
                )} />
                <FormField control={form.control} name="country" render={({ field }) => (
                    <FormItem><FormLabel className="text-xs font-bold">{t('Jurisdiction')}</FormLabel><Select onValueChange={field.onChange} value={field.value}><FormControl><SelectTrigger className="h-12 border-2"><SelectValue placeholder={t('Jurisdiction')} /></SelectTrigger></FormControl><SelectContent>{countries.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent></Select></FormItem>
                )} />
                 <FormField control={form.control} name="tone" render={({ field }) => (
                    <FormItem><FormLabel className="text-xs font-bold">{t('Copy Tone')}</FormLabel><Select onValueChange={field.onChange} value={field.value}><FormControl><SelectTrigger className="h-12 border-2"><SelectValue /></SelectTrigger></FormControl><SelectContent><SelectItem value="persuasive">{t('PERSUASIVE')}</SelectItem><SelectItem value="neutral">{t('NEUTRAL')}</SelectItem><SelectItem value="conservative">{t('CONSERVATIVE')}</SelectItem></SelectContent></Select></FormItem>
                )} />
                <FormField control={form.control} name="projectDescription" render={({ field }) => (
                    <FormItem><FormLabel className="text-xs font-bold">{t('Asset Objectives')}</FormLabel><FormControl><Textarea placeholder={t('Technical analytics...')} className="border-2 min-h-[160px] text-xs" {...field} /></FormControl><FormMessage /></FormItem>
                )} />
                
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
                        <Button type="submit" disabled={isLoading} className="w-full h-14 bg-primary text-primary-foreground font-bold text-xs shadow-xl shadow-primary/20">
                            {isLoading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : t('Authorize Deployment Run')}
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
                <p className="text-xs font-bold text-primary">{t('Writing your campaign...')}</p>
            </div>
        )}
        {result && (
          <div className="space-y-10">
            {savedToPlan && <JourneySaved current="pitch" />}
            <Card className="border-none shadow-2xl bg-[#020617] text-white overflow-hidden relative">
                <div className="scanning-line absolute inset-0 opacity-10 pointer-events-none"></div>
                <CardHeader className="border-b border-white/10 p-10 bg-white/5">
                    <p className="text-xs font-bold text-primary mb-2">{t('Campaign details')}</p>
                    <CardTitle className="text-4xl font-bold">{result.title}</CardTitle>
                </CardHeader>
                <CardContent className="p-10 space-y-12">
                    <Tabs defaultValue="pitch" className="w-full">
                        <TabsList className="bg-white/5 border-b border-white/10 h-14 p-1 w-full justify-start gap-8">
                            <TabsTrigger value="pitch" className="text-xs font-bold data-[state=active]:bg-primary">{t('Pitch Narrative')}</TabsTrigger>
                            <TabsTrigger value="technical" className="text-xs font-bold data-[state=active]:bg-primary">{t('Technical Annex')}</TabsTrigger>
                            <TabsTrigger value="social" className="text-xs font-bold data-[state=active]:bg-primary">{t('Social Pack')}</TabsTrigger>
                            <TabsTrigger value="faq" className="text-xs font-bold data-[state=active]:bg-primary">{t('Investor FAQ')}</TabsTrigger>
                        </TabsList>

                        <TabsContent value="pitch" className="pt-10 space-y-8">
                            <section>
                                <h4 className="text-xs font-bold text-primary mb-4 flex items-center gap-2"><Zap size={14}/> {t('Short discovery hook')}</h4>
                                <div className="p-8 bg-white/5 border border-white/10 font-bold text-lg italic opacity-90 leading-relaxed">"{result.summary}"</div>
                            </section>
                            <section>
                                <h4 className="text-xs font-bold text-primary mb-4 flex items-center gap-2"><FileText size={14}/> {t('Founder Story')}</h4>
                                <p className="text-sm font-bold leading-loose opacity-70 whitespace-pre-wrap">{result.story}</p>
                            </section>
                        </TabsContent>

                        <TabsContent value="technical" className="pt-10 space-y-12">
                             <div className="grid md:grid-cols-2 gap-10">
                                <div><h5 className="text-xs font-bold opacity-40 mb-3">{t('Problem Statement')}</h5><p className="text-xs font-bold leading-loose opacity-80">{result.problem}</p></div>
                                <div><h5 className="text-xs font-bold opacity-40 mb-3">{t('Solution architecture')}</h5><p className="text-xs font-bold leading-loose opacity-80">{result.solution}</p></div>
                             </div>
                             <Separator className="bg-white/10" />
                             <div className="p-8 border-2 border-dashed border-white/10 bg-white/5 space-y-4">
                                <h5 className="text-xs font-bold text-primary flex items-center gap-2"><AlertTriangle size={14}/> {t('Risk')}</h5>
                                <p className="text-xs font-bold leading-loose opacity-60 italic">{result.risk}</p>
                             </div>
                        </TabsContent>

                        <TabsContent value="social" className="pt-10 space-y-8">
                             {[
                                 { label: 'LinkedIn', content: result.social.linkedin, icon: Share2 },
                                 { label: 'Email', content: result.social.email, icon: Mail },
                                 { label: 'WhatsApp Loop', content: result.social.whatsapp, icon: MessageSquare },
                             ].map((pack, i) => (
                                <div key={i} className="p-8 bg-white/5 border border-white/10 space-y-4">
                                    <div className="flex justify-between items-center"><h5 className="text-xs font-bold text-primary flex items-center gap-2"><pack.icon size={14}/> {t(pack.label)}</h5><Button variant="ghost" className="h-8 text-xs font-bold" onClick={() => { navigator.clipboard.writeText(pack.content); toast({ title: t('Saved') }); }}>{t('Copy')}</Button></div>
                                    <p className="text-xs font-bold leading-loose opacity-70 italic whitespace-pre-wrap">"{pack.content}"</p>
                                </div>
                             ))}
                        </TabsContent>

                        <TabsContent value="faq" className="pt-10 space-y-6">
                            {result.faq.map((item, i) => (
                                <div key={i} className="p-6 border-l-4 border-l-primary bg-white/5 space-y-2">
                                    <h5 className="text-sm font-bold leading-none text-primary">{t('Q: {q}', { q: item.q })}</h5>
                                    <p className="text-xs font-bold opacity-60 leading-relaxed">{t('A: {a}', { a: item.a })}</p>
                                </div>
                            ))}
                        </TabsContent>
                    </Tabs>
                </CardContent>
            </Card>
          </div>
        )}
        {!isLoading && !result && (
            <div className="flex flex-col items-center justify-center h-96 border-2 border-dashed border-primary/10 opacity-30">
                <FileText size={48} className="mb-4 text-primary" />
                <p className="text-xs font-bold">{t('Awaiting technical parameters')}</p>
            </div>
        )}
      </div>

      <Dialog open={isConfirmOpen} onOpenChange={setIsConfirmOpen}>
        <DialogContent className="border-2 border-primary/20 shadow-2xl max-w-sm">
            <DialogHeader className="space-y-4">
                <div className="h-12 w-12 rounded-full bg-primary/10 flex items-center justify-center mx-auto"><Bot className="text-primary h-6 w-6" /></div>
                <DialogTitle className="text-center font-bold text-sm">{t('Authorize Copywriting Run')}</DialogTitle>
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
