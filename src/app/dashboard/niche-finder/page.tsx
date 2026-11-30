
'use client';

import { Alert, AlertDescription } from '@/components/ui/alert';
import { Separator } from '@/components/ui/separator';
import { useState, useEffect } from 'react';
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
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogFooter, DialogClose } from '@/components/ui/dialog';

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

  const onSubmit = (values: z.infer<typeof formSchema>) => {
    if (!checkAccess(ACU_COST, "AI Niche Finder Scouting")) {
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
      
      toast({ title: 'Discovery Node Finalized', description: `Charged ${response.acuCharged} ACU. Remaining Node Balance: ${balance - response.acuCharged}` });
    } catch (error: any) {
      toast({ variant: 'destructive', title: 'Gateway Fault', description: error.message });
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="grid gap-10 lg:grid-cols-4 items-start">
      <div className="lg:col-span-1 space-y-6">
        <Card className="rounded-none border-2 border-primary/10 shadow-2xl bg-white">
          <CardHeader className="bg-secondary/10 border-b">
            <div className="flex items-center justify-between">
                <CardTitle className="text-xs font-black uppercase tracking-[0.3em] flex items-center gap-2">
                    <Target className="w-4 h-4 text-primary" /> Discovery Agent
                </CardTitle>
                <Lock className="h-3 w-3 text-muted-foreground opacity-30" />
            </div>
            <div className="flex items-center justify-between mt-2">
                <CardDescription className="text-[10px] font-bold uppercase opacity-60">LOCKED MODULE</CardDescription>
                <Badge variant="outline" className="rounded-none h-5 px-2 border-primary/20 bg-white">
                    <Save className={cn("h-2.5 w-2.5 mr-1.5 text-primary", autosaveStatus === 'saving' && "animate-pulse")} />
                    <span className="text-[8px] font-black uppercase">{autosaveStatus === 'saving' ? 'Syncing' : 'Synced'}</span>
                </Badge>
            </div>
          </CardHeader>
          <CardContent className="pt-8">
            <Form {...form}>
              <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
                <FormField control={form.control} name="sector" render={({ field }) => (
                    <FormItem><FormLabel className="text-[10px] font-black uppercase">Sector focus</FormLabel><Select onValueChange={field.onChange} value={field.value}><FormControl><SelectTrigger className="rounded-none h-12 border-2"><SelectValue placeholder="Focus Node" /></SelectTrigger></FormControl><SelectContent>{projectCategories.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent></Select></FormItem>
                )} />
                 <FormField control={form.control} name="location" render={({ field }) => (
                    <FormItem><FormLabel className="text-[10px] font-black uppercase">Jurisdiction</FormLabel><Select onValueChange={field.onChange} value={field.value}><FormControl><SelectTrigger className="rounded-none h-12 border-2"><SelectValue placeholder="Country" /></SelectTrigger></FormControl><SelectContent>{countries.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent></Select></FormItem>
                )} />
                <FormField control={form.control} name="capitalAvailable" render={({ field }) => (
                    <FormItem><FormLabel className="text-[10px] font-black uppercase">Capital Node (Optional)</FormLabel><FormControl><Input type="number" placeholder="e.g., 50000" {...field} value={field.value ?? ''} className="rounded-none h-12 border-2" /></FormControl></FormItem>
                )} />
                <div className="pt-6 border-t border-primary/5">
                    <div className="flex justify-between items-center mb-6">
                        <span className="text-[10px] font-black uppercase tracking-widest text-primary flex items-center gap-1"><Zap size={12}/> Monetisation</span>
                        <Badge className="font-mono text-[10px] rounded-none">{ACU_COST} ACU NODE</Badge>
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
                            {isLoading ? <Loader2 className="mr-2 animate-spin h-4 w-4" /> : 'Run Scouting Cycle'}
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
                <p className="text-[10px] font-black uppercase tracking-[0.3em] text-primary">Scanning global jurisdictional telemetry...</p>
            </div>
        )}
        {result && (
            <div className="space-y-12">
                <div className="grid gap-8 md:grid-cols-2">
                    {result.niches.map((niche, index) => (
                        <Card key={index} className="rounded-none border-2 border-primary/5 hover:border-primary/20 transition-all shadow-xl bg-white flex flex-col">
                            <CardHeader className="bg-secondary/5 border-b py-6">
                                <div className="flex justify-between items-start">
                                    <span className="text-4xl font-black text-primary opacity-20">{index + 1}</span>
                                    <Badge className="bg-primary text-white rounded-none uppercase text-[8px] font-black h-5">OPPORTUNITY NODE</Badge>
                                </div>
                                <CardTitle className="text-xl font-black uppercase tracking-tighter mt-4">{niche.nicheName}</CardTitle>
                                <CardDescription className="text-[10px] font-bold uppercase text-primary tracking-widest mt-2">Revenue: {niche.revenueModel}</CardDescription>
                            </CardHeader>
                            <CardContent className="p-8 space-y-8">
                                <div className="grid grid-cols-2 gap-6">
                                    <div><p className="text-[8px] font-black uppercase opacity-40 mb-1">Success node</p><p className="text-xs font-bold uppercase">{niche.successProspectScore}/10</p></div>
                                    <div><p className="text-[8px] font-black uppercase opacity-40 mb-1">Competition</p><p className="text-xs font-bold uppercase">{niche.competitivenessScore}/10</p></div>
                                </div>
                                <div className="space-y-4 border-t border-primary/5 pt-6">
                                    <div className="flex items-start gap-4">
                                        <BarChart className="h-4 w-4 text-primary shrink-0" />
                                        <div><p className="text-[9px] font-black uppercase opacity-40 mb-1">Market Gap</p><p className="text-xs font-bold leading-relaxed uppercase">{niche.marketGap}</p></div>
                                    </div>
                                    <div className="flex items-start gap-4">
                                        <Users className="h-4 w-4 text-primary shrink-0" />
                                        <div><p className="text-[9px] font-black uppercase opacity-40 mb-1">Target Audience</p><p className="text-xs font-bold uppercase">{niche.targetAudience}</p></div>
                                    </div>
                                    <div className="flex items-start gap-4">
                                        <HandCoins className="h-4 w-4 text-primary shrink-0" />
                                        <div><p className="text-[9px] font-black uppercase opacity-40 mb-1">Entry Barrier</p><p className="text-xs font-bold uppercase">{niche.entryBarrier}</p></div>
                                    </div>
                                </div>
                            </CardContent>
                        </Card>
                    ))}
                </div>
            </div>
        )}
        {!isLoading && !result && (
            <div className="flex flex-col items-center justify-center h-96 border-2 border-dashed border-primary/10 opacity-30">
                <Lightbulb size={48} className="mb-4 text-primary" />
                <p className="text-[10px] font-black uppercase tracking-[0.2em]">Awaiting scouting parameters</p>
            </div>
        )}
      </div>

      <Dialog open={isConfirmOpen} onOpenChange={setIsConfirmOpen}>
        <DialogContent className="rounded-none border-2 border-primary/20 shadow-2xl max-w-sm">
            <DialogHeader className="space-y-4">
                <div className="h-12 w-12 rounded-full bg-primary/10 flex items-center justify-center mx-auto"><Bot className="text-primary h-6 w-6" /></div>
                <DialogTitle className="text-center font-black uppercase tracking-widest text-sm">Authorize Niche Scouting</DialogTitle>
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
