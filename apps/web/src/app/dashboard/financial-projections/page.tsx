
'use client';

import { Alert, AlertDescription } from '@/components/ui/alert';
import { useState, useEffect, useRef } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage, FormDescription } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Loader2, Sheet, FileText, Zap, Calculator, Bot, Lock, TrendingUp, AlertCircle, Info, PieChart, Save } from 'lucide-react';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { countries } from '@/lib/countries';
import { useAcuGate } from '@/hooks/use-acu-gate';
import { useToast } from '@/hooks/use-toast';
import { projectCategories } from '@/lib/data';
import { Badge } from '@/components/ui/badge';
import { useAutosave } from '@/hooks/use-autosave';
import { formatCurrency, cn } from '@/lib/utils';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { callAiGateway } from '@/lib/api-frontend-services';
import { useT } from '@/lib/i18n';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogFooter, DialogClose } from '@/components/ui/dialog';
import { Separator } from '@/components/ui/separator';
import { JourneySaved, JourneySteps, oneOf, planDescription, prefillUntouched, useFounderJourney, type FounderJourney } from '@/lib/founder-journey';

/**
 * @fileOverview INSTITUTIONAL LOCKED MODULE: AI Financial Projections.
 * Protocol: Agentic Commercial Modeler V55.
 * Mandatory: ACU Monetization via Centralized AI Gateway.
 */

const ACU_COST = 100;

const formSchema = z.object({
  industry: z.string().min(2, { message: 'Industry is required.' }),
  country: z.string().min(2, { message: 'Jurisdiction required.' }),
  currency: z.string().min(2, { message: 'Currency required.' }),
  projectDescription: z.string().min(50, { message: 'Detailed analytics required.' }),
  headcount: z.coerce.number().min(1),
  plannedCapex: z.coerce.number().min(0),
  grossMarginAssumptions: z.coerce.number().min(0).max(100),
  pricingModel: z.string().min(2),
  customerAcquisitionCost: z.coerce.number().min(0),
  taxes: z.coerce.number().min(0).max(100),
  financingCosts: z.coerce.number().min(0),
  seasonalityFlags: z.string().min(2),
});

type FinancialResult = {
    projections: { year: number, revenue: number, cost: number, profit: number, cashflow: number }[];
    breakEven: string;
    returnSim: string;
    valuation: string;
    riskFlags: string[];
    useOfFunds: string;
    assumptions: string[];
};

/**
 * Fills the fields this page shows, whichever shape the AI's answer has: yearly rows with
 * revenue/cost/profit/cashflow, or (current answers) revenue/cogs/opex/ebitda plus a quarterly cash flow.
 */
function normaliseProjections(raw: any): FinancialResult {
  const quarters: any[] = Array.isArray(raw?.cashflowForecast) ? raw.cashflowForecast : [];
  const rows: any[] = Array.isArray(raw?.projections) ? raw.projections : [];
  const num = (v: unknown) => (Number.isFinite(Number(v)) ? Number(v) : 0);
  return {
    projections: rows.map((p) => ({
      year: num(p.year),
      revenue: num(p.revenue),
      cost: p.cost !== undefined ? num(p.cost) : num(p.cogs) + num(p.opex),
      profit: p.profit !== undefined ? num(p.profit) : num(p.ebitda),
      cashflow: p.cashflow !== undefined ? num(p.cashflow) : quarters.filter((q) => num(q.year) === num(p.year)).reduce((sum, q) => sum + num(q.netCashflow), 0),
    })),
    breakEven: String(raw?.breakEven ?? raw?.breakEvenAnalysis ?? ''),
    returnSim: String(raw?.returnSim ?? raw?.repaymentSchedule ?? ''),
    valuation: String(raw?.valuation ?? raw?.equityValuationPath ?? ''),
    riskFlags: Array.isArray(raw?.riskFlags) ? raw.riskFlags : raw?.sensitivityAnalysis ? [String(raw.sensitivityAnalysis)] : [],
    useOfFunds: String(raw?.useOfFunds ?? ''),
    assumptions: Array.isArray(raw?.assumptions) ? raw.assumptions.map(String) : [],
  };
}

type Translate = (text: string, vars?: Record<string, string | number>) => string;

/** Short investor-facing texts for "Start a raise", e.g. "Year 1: $40,000 revenue". */
function projectionTexts(r: FinancialResult, currency: string, t: Translate): Omit<NonNullable<FounderJourney['projections']>, 'at'> {
  const money = (n: number) => {
    try {
      return formatCurrency(n, currency);
    } catch {
      return `${Math.round(n).toLocaleString('en-US')} ${currency}`;
    }
  };
  const year = (y: number) => (y > 0 && y < 100 ? t('Year {n}', { n: y }) : String(y));
  const lines = (key: string, pick: (p: FinancialResult['projections'][number]) => number) =>
    r.projections.map((p) => t(key, { year: year(p.year), amount: money(pick(p)) })).join('\n');
  const assumptions = r.assumptions.slice(0, 3).join('; ');
  return {
    revenueForecast: [lines('{year}: {amount} revenue', (p) => p.revenue), assumptions && t('Key assumptions: {list}', { list: assumptions })].filter(Boolean).join('\n'),
    expenseForecast: lines('{year}: {amount} costs', (p) => p.cost),
    profitForecast: lines('{year}: {amount} profit', (p) => p.profit),
    cashFlowForecast: lines('{year}: {amount} net cash flow', (p) => p.cashflow),
    breakEvenAnalysis: r.breakEven || undefined,
    useOfFunds: r.useOfFunds || undefined,
    investorReturns: [r.returnSim, r.valuation].filter(Boolean).join('\n') || undefined,
  };
}

export default function FinancialProjectionsPage() {
  const t = useT();
  const [projections, setProjections] = useState<FinancialResult | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isConfirmOpen, setIsConfirmOpen] = useState(false);
  const [pendingValues, setPendingValues] = useState<z.infer<typeof formSchema> | null>(null);
  const [currencyNode, setCurrencyNode] = useState('USD');
  const { checkAccess, balance, redirectToTopup } = useAcuGate();
  const { toast } = useToast();

  const form = useForm<z.infer<typeof formSchema>>({
    resolver: zodResolver(formSchema),
    defaultValues: { industry: '', country: '', currency: 'USD', projectDescription: '', headcount: 1, plannedCapex: 0, grossMarginAssumptions: 50, pricingModel: '', customerAcquisitionCost: 0, taxes: 20, financingCosts: 0, seasonalityFlags: 'N/A' },
  });

  const { debouncedSave } = useAutosave({
    collection: 'ai_strategic_outputs',
    docId: 'latest_financial_projections',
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
      currency: 'USD',
      projectDescription: planDescription(journey, t, { terms: true }),
      // The money raised is what the business plans to spend.
      plannedCapex: journey.terms?.targetAmount ?? b.targetAmount,
      pricingModel: b.businessModel,
    });
  }, [loaded, journey, form, t]);

  const onSubmit = (values: z.infer<typeof formSchema>) => {
    if (!checkAccess(ACU_COST, t('AI Financial Projections Modeling'))) {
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
    setProjections(null);
    setCurrencyNode(pendingValues.currency);
    try {
      const response = await callAiGateway({
          feature: "FINANCIAL_PROJECTIONS",
          prompt: "",
          context: pendingValues
      });
      
      const parsed = JSON.parse(response.result);
      const normalised = normaliseProjections(parsed);
      setProjections(normalised);
      debouncedSave({ input: pendingValues, result: parsed });
      await update({ projections: { ...projectionTexts(normalised, pendingValues.currency, t), at: new Date().toISOString() } }, 'Financial projections added to the plan');
      setSavedToPlan(true);

      toast({ title: t('Modeling Cycle Finalized'), description: t('Charged {n} ACU. Remaining balance: {balance}', { n: response.acuCharged, balance: balance - response.acuCharged }) });
    } catch (error: any) {
      toast({ variant: 'destructive', title: t('Gateway Fault'), description: t(error.message) });
    } finally {
      setIsLoading(false);
    }
  };

  const handleExportPDF = () => {
    if (!projections) return;
    const doc = new jsPDF();
    doc.text(t('Financial Projection'), 14, 20);
    autoTable(doc, {
        head: [[t('Year'), t('Revenue'), t('Cost'), t('Profit'), t('Cashflow')]],
        body: projections.projections.map((p: any) => [p.year, formatCurrency(p.revenue, currencyNode), formatCurrency(p.cost, currencyNode), formatCurrency(p.profit, currencyNode), formatCurrency(p.cashflow, currencyNode)]),
        startY: 30,
        headStyles: { fillColor: [0, 128, 128] },
    });
    doc.save("os_projections_node.pdf");
  };

  return (
    <div className="grid gap-10 lg:grid-cols-4">
      <div className="lg:col-span-4"><JourneySteps current="projections" journey={journey} /></div>
      <div className="lg:col-span-1">
        <Card className="border-2 border-primary/10 shadow-2xl bg-card">
          <CardHeader className="bg-secondary/10 border-b">
            <div className="flex items-center justify-between">
                <CardTitle className="text-xs font-bold flex items-center gap-2">
                    <Calculator className="w-4 h-4 text-primary" /> {t('Commercial Agent')}
                </CardTitle>
                <Lock className="h-3 w-3 text-muted-foreground opacity-30" />
            </div>
            <CardDescription className="text-xs font-bold opacity-60">{t('High-fidelity asset modeling.')}</CardDescription>
          </CardHeader>
          <CardContent className="pt-8">
            <Form {...form}>
              <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
                <FormField control={form.control} name="industry" render={({ field }) => (
                    <FormItem><FormLabel className="text-xs font-bold">{t('Sector')}</FormLabel><Select onValueChange={field.onChange} value={field.value}><FormControl><SelectTrigger className="h-10 border-2"><SelectValue placeholder={t('Focus')} /></SelectTrigger></FormControl><SelectContent>{projectCategories.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent></Select></FormItem>
                )} />
                <div className="grid grid-cols-2 gap-4">
                    <FormField control={form.control} name="currency" render={({ field }) => (<FormItem><FormLabel className="text-xs font-bold">{t('Currency')}</FormLabel><FormControl><Input {...field} className="h-10 border-2" /></FormControl></FormItem>)} />
                    <FormField control={form.control} name="headcount" render={({ field }) => (<FormItem><FormLabel className="text-xs font-bold">{t('Headcount')}</FormLabel><FormControl><Input type="number" {...field} className="h-10 border-2" /></FormControl></FormItem>)} />
                </div>
                <FormField control={form.control} name="pricingModel" render={({ field }) => (<FormItem><FormLabel className="text-xs font-bold">{t('Pricing Architecture')}</FormLabel><FormControl><Input placeholder={t('e.g. Subscription')} {...field} className="h-10 border-2" /></FormControl></FormItem>)} />
                <FormField control={form.control} name="projectDescription" render={({ field }) => (<FormItem><FormLabel className="text-xs font-bold">{t('Business Analytics')}</FormLabel><FormControl><Textarea rows={5} {...field} className="border-2 text-xs" /></FormControl></FormItem>)} />
                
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
                            {isLoading ? <Loader2 className="mr-2 animate-spin h-4 w-4" /> : t('Run Modeling Cycle')}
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
                <p className="text-xs font-bold text-primary">{t('Building your projections...')}</p>
            </div>
        )}
        {projections && (
          <div className="space-y-10">
            {savedToPlan && <JourneySaved current="projections" />}
            <div className="flex justify-between items-center bg-[#020617] text-white p-6">
                <div className="space-y-1">
                    <p className="text-xs font-bold text-primary">{t('Projections ready')}</p>
                    <h3 className="text-xl font-bold">{t('P&L Forecast')}</h3>
                </div>
                <Button variant="outline" size="sm" onClick={handleExportPDF} className="border-white/20 text-white hover:bg-white/10 h-10 px-6 font-bold text-xs"><FileText className="mr-2 h-3 w-3"/> {t('Export Artifact')}</Button>
            </div>

            <Card className="border-primary/10 shadow-xl bg-card overflow-hidden">
                <Table>
                    <TableHeader className="bg-muted/50"><TableRow>
                        <TableHead className="text-xs font-bold pl-8">{t('Fiscal cycle')}</TableHead>
                        <TableHead className="text-xs font-bold text-right">{t('Revenue')}</TableHead>
                        <TableHead className="text-xs font-bold text-right">{t('Cashflow')}</TableHead>
                        <TableHead className="text-xs font-bold text-right pr-8">{t('Predicted Profit')}</TableHead>
                    </TableRow></TableHeader>
                    <TableBody>
                        {projections.projections.map((p: any) => (
                            <TableRow key={p.year} className="hover:bg-primary/5 transition-colors">
                                <TableCell className="pl-8 py-6"><div className="font-bold text-xs">{t('Year {n} Node', { n: p.year })}</div></TableCell>
                                <TableCell className="text-right font-bold text-sm">{formatCurrency(p.revenue, currencyNode)}</TableCell>
                                <TableCell className="text-right font-bold text-sm">{formatCurrency(p.cashflow, currencyNode)}</TableCell>
                                <TableCell className="text-right pr-8 font-bold text-sm text-green-600">+{formatCurrency(p.profit, currencyNode)}</TableCell>
                            </TableRow>
                        ))}
                    </TableBody>
                </Table>
            </Card>

            <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
                <Card className="border-none shadow-xl bg-card p-6 space-y-4">
                    <h4 className="text-xs font-bold text-primary flex items-center gap-2"><TrendingUp size={14}/> {t('Break-Even')}</h4>
                    <p className="text-xs font-bold">{projections.breakEven}</p>
                </Card>
                <Card className="border-none shadow-xl bg-card p-6 space-y-4">
                    <h4 className="text-xs font-bold text-primary flex items-center gap-2"><PieChart size={14}/> {t('Investor Return')}</h4>
                    <p className="text-xs font-bold">{projections.returnSim}</p>
                </Card>
                <Card className="border-none shadow-xl bg-card p-6 space-y-4">
                    <h4 className="text-xs font-bold text-primary flex items-center gap-2"><Zap size={14}/> {t('Valuation')}</h4>
                    <p className="text-xs font-bold">{projections.valuation}</p>
                </Card>
            </div>
          </div>
        )}
        {!isLoading && !projections && (
            <div className="flex flex-col items-center justify-center h-96 border-2 border-dashed border-primary/10 opacity-30">
                <Calculator size={48} className="mb-4 text-primary" />
                <p className="text-xs font-bold">{t('Awaiting commercial parameters')}</p>
            </div>
        )}
      </div>

      <Dialog open={isConfirmOpen} onOpenChange={setIsConfirmOpen}>
        <DialogContent className="border-2 border-primary/20 shadow-2xl max-w-sm">
            <DialogHeader className="space-y-4">
                <div className="h-12 w-12 rounded-full bg-primary/10 flex items-center justify-center mx-auto"><Bot className="text-primary h-6 w-6" /></div>
                <DialogTitle className="text-center font-bold text-sm">{t('Authorize Modeling Run')}</DialogTitle>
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
