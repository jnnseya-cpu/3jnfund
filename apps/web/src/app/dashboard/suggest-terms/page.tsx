
'use client';

import { Alert, AlertDescription } from '@/components/ui/alert';
import { useState, useEffect, useRef } from 'react';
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
import { useI18n } from '@/lib/i18n';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogFooter, DialogClose } from '@/components/ui/dialog';
import { localeOf } from '@3jn/shared/i18n';
import { EQUITY_RULES, ROYALTY_RULES, clampCampaignDays } from '@3jn/shared/deal-terms';
import { JourneySaved, JourneySteps, offerLine, oneOf, planDescription, prefillUntouched, useFounderJourney, type FounderJourney } from '@/lib/founder-journey';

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
  targetAmount: z.coerce.number().min(10, 'Target must be at least 10.'),
  projectDescription: z.string().min(50, { message: 'Detailed analytics required (min 50).' }),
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

/** The first number in a text such as "$100,000", "10%", "$1.5m" or "2x". */
function firstNumber(v: unknown, opts: { money?: boolean } = {}): number | undefined {
  if (typeof v === 'number') return Number.isFinite(v) ? v : undefined;
  if (typeof v !== 'string') return undefined;
  const m = v.replace(/,/g, '').match(/(\d+(?:\.\d+)?)\s*(k|m|million|thousand)?\b/i);
  if (!m) return undefined;
  let n = Number(m[1]);
  const unit = (m[2] ?? '').toLowerCase();
  if (opts.money && (unit === 'k' || unit === 'thousand')) n *= 1_000;
  if (opts.money && (unit === 'm' || unit === 'million')) n *= 1_000_000;
  return Number.isFinite(n) ? n : undefined;
}
const clamp = (n: number | undefined, min: number, max: number) => (n === undefined ? undefined : Math.min(max, Math.max(min, n)));

/**
 * Turns the AI's suggestion into the plan's terms. The AI answers with texts (fundingAsk "$100,000",
 * equityPercentage "10%", royaltyTerms "5% of revenue until 2x ...") or, in older answers, with numbers
 * (equityPct, profitSharePct); both are read. Values are kept within the platform's deal rules.
 */
function termsForPlan(raw: any, input: { targetAmount: number }): NonNullable<FounderJourney['terms']> {
  const royaltyText = typeof raw?.royaltyTerms === 'string' ? raw.royaltyTerms : '';
  const equity = clamp(firstNumber(raw?.equityPct) ?? firstNumber(raw?.equityPercentage), 0, EQUITY_RULES.investorPoolMaxPct);
  const revenue = clamp(firstNumber(raw?.profitSharePct) ?? firstNumber(royaltyText.match(/\d+(?:\.\d+)?\s*%/)?.[0]), 0, ROYALTY_RULES.revenueShareMaxPct);
  const capText = royaltyText.match(/(\d+(?:\.\d+)?)\s*(?:x|×|times)/i)?.[1];
  const repaymentCap = capText ? clamp(Number(capText), ROYALTY_RULES.repaymentCapMin, ROYALTY_RULES.repaymentCapMax) : undefined;
  const months = royaltyText.match(/(\d+)\s*months?/i)?.[1];
  const years = royaltyText.match(/(\d+)\s*years?/i)?.[1];
  const termMonths = months ? Number(months) : years ? Number(years) * 12 : undefined;
  const freq = /monthly|each month|every month/i.test(royaltyText) ? 'MONTHLY' : /quarter/i.test(royaltyText) ? 'QUARTERLY' : /annual|yearly|each year|every year/i.test(royaltyText) ? 'ANNUALLY' : undefined;
  const days = firstNumber(raw?.campaignDays ?? raw?.campaignDurationDays);
  // Equity when the AI suggests a share of the company; revenue share when it only suggests a share of revenue.
  const fundingType: 'Equity' | 'Royalty' = equity ? 'Equity' : revenue ? 'Royalty' : 'Equity';
  return {
    fundingType,
    targetAmount: firstNumber(raw?.fundingAsk, { money: true }) ?? (Number(input.targetAmount) || undefined),
    minimumInvestment: firstNumber(raw?.minimumInvestment, { money: true }),
    equityOffered: equity || undefined,
    profitShareOffered: revenue || undefined,
    repaymentCap,
    termMonths: clamp(termMonths, ROYALTY_RULES.termMonthsMin, ROYALTY_RULES.termMonthsMax),
    payoutFrequency: freq,
    campaignDays: days ? clampCampaignDays(days) : undefined,
    summary: typeof raw?.reasoning === 'string' ? raw.reasoning : undefined,
    at: new Date().toISOString(),
  };
}

/** Fills the fields this page shows, whichever shape the AI's answer has. */
function displayTerms(raw: any, plan: NonNullable<FounderJourney['terms']>): TermsResult {
  const equity = Number(raw?.equityPct ?? plan.equityOffered ?? 0);
  return {
    equityPct: equity,
    profitSharePct: Number(raw?.profitSharePct ?? plan.profitShareOffered ?? 0),
    founderControl: Number(raw?.founderControl ?? 100 - equity),
    investorPool: Number(raw?.investorPool ?? equity),
    singleCap: Number(raw?.singleCap ?? EQUITY_RULES.singleInvestorMaxPct),
    minEntry: Number(raw?.minEntry ?? 0),
    successFee: Number(raw?.successFee ?? Math.round((plan.targetAmount ?? 0) * 0.05)),
    processingFee: Number(raw?.processingFee ?? 0),
    ownershipSimulation: String(raw?.ownershipSimulation ?? [raw?.fundingAsk, raw?.equityPercentage].filter(Boolean).join(' · ')),
    dilutionImpact: String(raw?.dilutionImpact ?? raw?.royaltyTerms ?? ''),
    reasoning: String(raw?.reasoning ?? ''),
  };
}

export default function SuggestTermsPage() {
  const { t, lang } = useI18n();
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
      targetAmount: b.targetAmount,
      projectDescription: planDescription(journey, t),
    });
  }, [loaded, journey, form, t]);

  const onSubmit = (values: z.infer<typeof formSchema>) => {
    if (!checkAccess(ACU_COST, t('AI Funding Terms Generation'))) {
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
      const planTerms = termsForPlan(parsed, pendingValues);
      setTerms(displayTerms(parsed, planTerms));
      debouncedSave({ input: pendingValues, result: parsed });
      await update({
        terms: planTerms,
        business: {
          sector: pendingValues.sector,
          location: pendingValues.location,
          fundingType: planTerms.fundingType,
          targetAmount: planTerms.targetAmount,
        },
      }, 'Suggested terms added to the plan');
      setSavedToPlan(true);

      toast({ title: t('Terms Finalized'), description: t('Charged {n} ACU. Remaining balance: {balance}', { n: response.acuCharged, balance: balance - response.acuCharged }) });
    } catch (error: any) {
      toast({ variant: 'destructive', title: t('Gateway Fault'), description: t(error.message) });
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="grid gap-10 lg:grid-cols-4">
      <div className="lg:col-span-4"><JourneySteps current="terms" journey={journey} /></div>
      <div className="lg:col-span-1">
        <Card className="border-2 border-primary/10 shadow-2xl bg-card">
          <CardHeader className="bg-secondary/10 border-b">
            <div className="flex items-center justify-between">
                <CardTitle className="text-xs font-bold flex items-center gap-2">
                    <Scale className="w-4 h-4 text-primary" /> {t('Strategy Agent')}
                </CardTitle>
                <Lock className="h-3 w-3 text-muted-foreground opacity-30" />
            </div>
            <CardDescription className="text-xs font-bold opacity-60">{t('OPTIMIZE FUNDING ARCHITECTURE')}</CardDescription>
          </CardHeader>
          <CardContent className="pt-8">
            <Form {...form}>
              <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
                <FormField control={form.control} name="sector" render={({ field }) => (
                    <FormItem><FormLabel className="text-xs font-bold">{t('Sector focus')}</FormLabel><Select onValueChange={field.onChange} value={field.value}><FormControl><SelectTrigger className="h-11 border-2"><SelectValue placeholder={t('Focus')} /></SelectTrigger></FormControl><SelectContent>{projectCategories.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent></Select></FormItem>
                )} />
                <FormField control={form.control} name="location" render={({ field }) => (
                    <FormItem><FormLabel className="text-xs font-bold">{t('Jurisdiction')}</FormLabel><Select onValueChange={field.onChange} value={field.value}><FormControl><SelectTrigger className="h-11 border-2"><SelectValue placeholder={t('Jurisdiction')} /></SelectTrigger></FormControl><SelectContent>{countries.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent></Select></FormItem>
                )} />
                <FormField control={form.control} name="targetAmount" render={({ field }) => (
                    <FormItem><FormLabel className="text-xs font-bold">{t('Target')}</FormLabel><FormControl><Input type="number" {...field} className="h-11 border-2 font-bold" /></FormControl></FormItem>
                )} />
                <FormField control={form.control} name="projectDescription" render={({ field }) => (
                    <FormItem><FormLabel className="text-xs font-bold">{t('Asset specification')}</FormLabel><FormControl><Textarea rows={6} {...field} className="border-2 text-xs" /></FormControl></FormItem>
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
                        <Button type="submit" disabled={isLoading} className="w-full h-12 bg-primary text-primary-foreground font-bold text-xs shadow-xl shadow-primary/20">
                            {isLoading ? <Loader2 className="mr-2 animate-spin h-4 w-4" /> : t('Run Strategy Cycle')}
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
                <p className="text-xs font-bold text-primary">{t('Calculating optimal jurisdictional capital...')}</p>
            </div>
        )}
        {terms && (
          <div className="space-y-10">
            {savedToPlan && <JourneySaved current="terms" message={[t('Saved to your plan.'), offerLine(journey?.terms, t)].filter(Boolean).join(' ')} />}
            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
                <Card className="border-none shadow-2xl bg-[#020617] text-white p-6 flex flex-col justify-center">
                    <p className="text-xs font-bold opacity-40 mb-3 text-primary">{t('Founder')}</p>
                    <div className="text-2xl font-bold">{t('{n}% Control', { n: terms.founderControl })}</div>
                </Card>
                <Card className="border-none shadow-2xl bg-card p-6 flex flex-col justify-center border-primary/10">
                    <p className="text-xs font-bold opacity-40 mb-3">{t('Equity Pool')}</p>
                    <div className="text-2xl font-bold text-primary">{t('{n}% Alpha', { n: terms.equityPct })}</div>
                </Card>
                <Card className="border-none shadow-2xl bg-card p-6 flex flex-col justify-center border-primary/10">
                    <p className="text-xs font-bold opacity-40 mb-3">{t('Single Cap')}</p>
                    <div className="text-2xl font-bold text-primary">{t('{n}% Node', { n: terms.singleCap })}</div>
                </Card>
                <Card className="border-none shadow-2xl bg-card p-6 flex flex-col justify-center border-primary/10">
                    <p className="text-xs font-bold opacity-40 mb-3">{t('Min Entry')}</p>
                    <div className="text-2xl font-bold text-primary">{t('{n}% Pool', { n: terms.minEntry })}</div>
                </Card>
            </div>

            <div className="grid md:grid-cols-2 gap-8">
                 <Card className="border-primary/10 bg-card p-10 space-y-6 shadow-xl relative overflow-hidden">
                    <h4 className="text-xs font-bold text-primary flex items-center gap-2"><PieChart size={18}/> {t('Ownership Simulation')}</h4>
                    <p className="text-sm font-bold leading-loose text-foreground/80 italic">"{terms.ownershipSimulation}"</p>
                    <Separator />
                    <p className="text-xs font-bold opacity-60 leading-relaxed text-muted-foreground">{t('Dilution Impact: {text}', { text: terms.dilutionImpact })}</p>
                </Card>

                <Card className="border-primary/10 bg-card p-10 space-y-6 shadow-xl relative overflow-hidden">
                    <h4 className="text-xs font-bold text-primary flex items-center gap-2"><Landmark size={18}/> {t('Fee')}</h4>
                    <div className="space-y-4">
                        <div className="flex justify-between items-center border-b pb-2">
                            <span className="text-xs font-bold opacity-40">{t('Owner Success Fee (5%)')}</span>
                            <span className="text-sm font-bold text-primary">${terms.successFee.toLocaleString(localeOf(lang))}</span>
                        </div>
                        <div className="flex justify-between items-center border-b pb-2">
                            <span className="text-xs font-bold opacity-40">{t('Investor Fee (2%)')}</span>
                            <span className="text-sm font-bold">{t('Reflects at point of payments')}</span>
                        </div>
                    </div>
                </Card>
            </div>

            <Card className="border-primary/10 bg-card p-10 space-y-6 shadow-xl relative overflow-hidden">
                <div className="scanning-line absolute inset-0 opacity-5 pointer-events-none"></div>
                <h4 className="text-xs font-bold text-primary flex items-center gap-2"><Bot size={18}/> {t('Reasoning')}</h4>
                <div className="p-8 bg-secondary border-l-4 border-l-primary italic">
                    <p className="text-sm font-bold leading-loose opacity-70">"{terms.reasoning}"</p>
                </div>
            </Card>

            <div className="p-8 border-2 border-dashed border-primary/20 flex items-center gap-6">
                <ShieldCheck className="text-primary h-10 w-10 shrink-0 opacity-40" />
                <p className="text-xs font-bold leading-relaxed text-muted-foreground">{t('Founder protection: These terms enforce the 3JN Smart Founder Protection Model™ (51% Retained Control). Automated Diligence Active.')}</p>
            </div>
          </div>
        )}
        {!isLoading && !terms && (
            <div className="flex flex-col items-center justify-center h-96 border-2 border-dashed border-primary/10 opacity-30">
                <Scale size={48} className="mb-4 text-primary" />
                <p className="text-xs font-bold">{t('Awaiting strategic parameters')}</p>
            </div>
        )}
      </div>

      <Dialog open={isConfirmOpen} onOpenChange={setIsConfirmOpen}>
        <DialogContent className="border-2 border-primary/20 shadow-2xl max-w-sm">
            <DialogHeader className="space-y-4">
                <div className="h-12 w-12 rounded-full bg-primary/10 flex items-center justify-center mx-auto"><Bot className="text-primary h-6 w-6" /></div>
                <DialogTitle className="text-center font-bold text-sm">{t('Authorize Strategy Run')}</DialogTitle>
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
