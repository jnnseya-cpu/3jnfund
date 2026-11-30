
'use client';

import { Alert, AlertDescription } from '@/components/ui/alert';
import { useState, useEffect } from 'react';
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
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogFooter, DialogClose } from '@/components/ui/dialog';
import { Separator } from '@/components/ui/separator';

/**
 * @fileOverview INSTITUTIONAL LOCKED MODULE: AI Financial Projections.
 * Protocol: Agentic Commercial Modeler V55.
 * Mandatory: ACU Monetization via Centralized AI Gateway.
 */

const ACU_COST = 100;

const formSchema = z.object({
  industry: z.string().min(2, { message: 'Industry is required.' }),
  country: z.string().min(2, { message: 'Jurisdiction required.' }),
  currency: z.string().min(2, { message: 'Currency node required.' }),
  projectDescription: z.string().min(50, { message: 'Detailed telemetry required.' }),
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

export default function FinancialProjectionsPage() {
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

  const onSubmit = (values: z.infer<typeof formSchema>) => {
    if (!checkAccess(ACU_COST, "AI Financial Projections Modeling")) {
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
      setProjections(parsed);
      debouncedSave({ input: pendingValues, result: parsed });

      toast({ title: 'Modeling Cycle Finalized', description: `Charged ${response.acuCharged} ACU. Remaining Balance: ${balance - response.acuCharged}` });
    } catch (error: any) {
      toast({ variant: 'destructive', title: 'Gateway Fault', description: error.message });
    } finally {
      setIsLoading(false);
    }
  };

  const handleExportPDF = () => {
    if (!projections) return;
    const doc = new jsPDF();
    doc.text("Institutional Financial Projection Node", 14, 20);
    autoTable(doc, {
        head: [['Year', 'Revenue', 'Cost', 'Profit', 'Cashflow']],
        body: projections.projections.map((p: any) => [p.year, formatCurrency(p.revenue, currencyNode), formatCurrency(p.cost, currencyNode), formatCurrency(p.profit, currencyNode), formatCurrency(p.cashflow, currencyNode)]),
        startY: 30,
        headStyles: { fillColor: [0, 128, 128] },
    });
    doc.save("os_projections_node.pdf");
  };

  return (
    <div className="grid gap-10 lg:grid-cols-4">
      <div className="lg:col-span-1">
        <Card className="rounded-none border-2 border-primary/10 shadow-2xl bg-white">
          <CardHeader className="bg-secondary/10 border-b">
            <div className="flex items-center justify-between">
                <CardTitle className="text-xs font-black uppercase tracking-[0.3em] flex items-center gap-2">
                    <Calculator className="w-4 h-4 text-primary" /> Commercial Agent
                </CardTitle>
                <Lock className="h-3 w-3 text-muted-foreground opacity-30" />
            </div>
            <CardDescription className="text-[10px] font-bold uppercase opacity-60">High-fidelity asset modeling.</CardDescription>
          </CardHeader>
          <CardContent className="pt-8">
            <Form {...form}>
              <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
                <FormField control={form.control} name="industry" render={({ field }) => (
                    <FormItem><FormLabel className="text-[10px] font-black uppercase">Sector</FormLabel><Select onValueChange={field.onChange} value={field.value}><FormControl><SelectTrigger className="rounded-none h-10 border-2"><SelectValue placeholder="Focus Node" /></SelectTrigger></FormControl><SelectContent>{projectCategories.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent></Select></FormItem>
                )} />
                <div className="grid grid-cols-2 gap-4">
                    <FormField control={form.control} name="currency" render={({ field }) => (<FormItem><FormLabel className="text-[10px] font-black uppercase">Currency</FormLabel><FormControl><Input {...field} className="rounded-none h-10 border-2" /></FormControl></FormItem>)} />
                    <FormField control={form.control} name="headcount" render={({ field }) => (<FormItem><FormLabel className="text-[10px] font-black uppercase">Headcount</FormLabel><FormControl><Input type="number" {...field} className="rounded-none h-10 border-2" /></FormControl></FormItem>)} />
                </div>
                <FormField control={form.control} name="pricingModel" render={({ field }) => (<FormItem><FormLabel className="text-[10px] font-black uppercase">Pricing Architecture</FormLabel><FormControl><Input placeholder="e.g. Subscription" {...field} className="rounded-none h-10 border-2" /></FormControl></FormItem>)} />
                <FormField control={form.control} name="projectDescription" render={({ field }) => (<FormItem><FormLabel className="text-[10px] font-black uppercase">Business Telemetry</FormLabel><FormControl><Textarea rows={5} {...field} className="rounded-none border-2 text-xs" /></FormControl></FormItem>)} />
                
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
                            {isLoading ? <Loader2 className="mr-2 animate-spin h-4 w-4" /> : 'Run Modeling Cycle'}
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
                <p className="text-[10px] font-black uppercase tracking-[0.3em] text-primary">Orchestrating agentic commercial modeling...</p>
            </div>
        )}
        {projections && (
          <div className="space-y-10">
            <div className="flex justify-between items-center bg-[#020617] text-white p-6 rounded-none">
                <div className="space-y-1">
                    <p className="text-[9px] font-black uppercase tracking-[0.4em] text-primary">Projection Cycle: Authorized</p>
                    <h3 className="text-xl font-black uppercase tracking-tighter">Institutional P&L Forecast</h3>
                </div>
                <Button variant="outline" size="sm" onClick={handleExportPDF} className="rounded-none border-white/20 text-white hover:bg-white/10 h-10 px-6 font-black uppercase text-[10px]"><FileText className="mr-2 h-3 w-3"/> Export Artifact</Button>
            </div>

            <Card className="rounded-none border-primary/10 shadow-xl bg-white overflow-hidden">
                <Table>
                    <TableHeader className="bg-muted/50"><TableRow>
                        <TableHead className="text-[10px] font-black uppercase pl-8">Fiscal cycle</TableHead>
                        <TableHead className="text-[10px] font-black uppercase text-right">Revenue node</TableHead>
                        <TableHead className="text-[10px] font-black uppercase text-right">Cashflow node</TableHead>
                        <TableHead className="text-[10px] font-black uppercase text-right pr-8">Predicted Profit</TableHead>
                    </TableRow></TableHeader>
                    <TableBody>
                        {projections.projections.map((p: any) => (
                            <TableRow key={p.year} className="hover:bg-primary/5 transition-colors">
                                <TableCell className="pl-8 py-6"><div className="font-black text-xs uppercase tracking-tight">Year {p.year} Node</div></TableCell>
                                <TableCell className="text-right font-black text-sm">{formatCurrency(p.revenue, currencyNode)}</TableCell>
                                <TableCell className="text-right font-black text-sm">{formatCurrency(p.cashflow, currencyNode)}</TableCell>
                                <TableCell className="text-right pr-8 font-black text-sm text-green-600">+{formatCurrency(p.profit, currencyNode)}</TableCell>
                            </TableRow>
                        ))}
                    </TableBody>
                </Table>
            </Card>

            <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
                <Card className="rounded-none border-none shadow-xl bg-white p-6 space-y-4">
                    <h4 className="text-[10px] font-black uppercase tracking-[0.3em] text-primary flex items-center gap-2"><TrendingUp size={14}/> Break-Even</h4>
                    <p className="text-xs font-bold uppercase">{projections.breakEven}</p>
                </Card>
                <Card className="rounded-none border-none shadow-xl bg-white p-6 space-y-4">
                    <h4 className="text-[10px] font-black uppercase tracking-[0.3em] text-primary flex items-center gap-2"><PieChart size={14}/> Investor Return</h4>
                    <p className="text-xs font-bold uppercase">{projections.returnSim}</p>
                </Card>
                <Card className="rounded-none border-none shadow-xl bg-white p-6 space-y-4">
                    <h4 className="text-[10px] font-black uppercase tracking-[0.3em] text-primary flex items-center gap-2"><Zap size={14}/> Valuation</h4>
                    <p className="text-xs font-bold uppercase">{projections.valuation}</p>
                </Card>
            </div>
          </div>
        )}
        {!isLoading && !projections && (
            <div className="flex flex-col items-center justify-center h-96 border-2 border-dashed border-primary/10 opacity-30">
                <Calculator size={48} className="mb-4 text-primary" />
                <p className="text-[10px] font-black uppercase tracking-[0.2em]">Awaiting commercial parameters</p>
            </div>
        )}
      </div>

      <Dialog open={isConfirmOpen} onOpenChange={setIsConfirmOpen}>
        <DialogContent className="rounded-none border-2 border-primary/20 shadow-2xl max-w-sm">
            <DialogHeader className="space-y-4">
                <div className="h-12 w-12 rounded-full bg-primary/10 flex items-center justify-center mx-auto"><Bot className="text-primary h-6 w-6" /></div>
                <DialogTitle className="text-center font-black uppercase tracking-widest text-sm">Authorize Modeling Run</DialogTitle>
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
