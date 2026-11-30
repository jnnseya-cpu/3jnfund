
'use client';

import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Form, FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { useToast } from '@/hooks/use-toast';
import { Separator } from '@/components/ui/separator';
import type { SuggestPlatformFeesOutput } from '@/ai/flows/suggest-platform-fees';
import { useState, useEffect } from 'react';
import { Bot, Loader2, Sparkles, Save } from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { useAutosave } from '@/hooks/use-autosave';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import { runAiFeature } from '@/lib/api-frontend-services';

const settingsFormSchema = z.object({
  commissionRate: z.coerce.number().min(0).max(100),
  maintenanceMode: z.boolean(),
  newProjectNotifications: z.boolean(),
  payoutNotifications: z.boolean(),
  maxAiRiskScoreForAutoRelease: z.coerce.number().min(0).max(100),
  max_single_unverified_amount: z.coerce.number().min(0),
  aiMarkupMultiplier: z.coerce.number().min(1),
  promoExpiryDays: z.coerce.number().min(1),
});

type SettingsFormValues = z.infer<typeof settingsFormSchema>;

export default function PlatformSettingsPage() {
  const { toast } = useToast();
  const [isLoadingSuggestion, setIsLoadingSuggestion] = useState(false);
  const [suggestion, setSuggestion] = useState<SuggestPlatformFeesOutput | null>(null);

  const form = useForm<SettingsFormValues>({
    resolver: zodResolver(settingsFormSchema),
    defaultValues: {
      commissionRate: 5,
      maintenanceMode: false,
      newProjectNotifications: true,
      payoutNotifications: true,
      maxAiRiskScoreForAutoRelease: 40,
      max_single_unverified_amount: 5000,
      aiMarkupMultiplier: 3,
      promoExpiryDays: 14,
    },
  });

  const formData = useWatch({ control: form.control });
  const { debouncedSave, status: autosaveStatus } = useAutosave({
    collection: 'billing_settings',
    docId: 'global',
    debounceMs: 2000
  });

  useEffect(() => {
    debouncedSave(formData);
  }, [formData, debouncedSave]);

  const getFeeSuggestion = async () => {
    setIsLoadingSuggestion(true);
    setSuggestion(null);
    try {
        const result = await runAiFeature<SuggestPlatformFeesOutput>('PLATFORM_FEES', {
            currentOwnerFee: form.getValues('commissionRate'),
            currentInvestorFee: 2,
            marketAnalysis: {
                competitorOwnerFees: [4.5, 5.5, 6],
                competitorInvestorFees: [1.5, 2.5, 3],
                platformGrowthRate: 12,
                averageCampaignSuccessRate: 75,
            }
        });
        setSuggestion(result);
    } catch (error) {
        console.error("Failed to get fee suggestion", error);
        toast({ title: "Prediction Agent Offline", variant: "destructive" });
    } finally {
        setIsLoadingSuggestion(false);
    }
  };

  const handleApplyFees = (ownerFee: number) => {
    form.setValue('commissionRate', ownerFee);
    toast({ title: "Operational Parameters Updated", description: "Strategic fee recommendations applied." });
  };

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between">
        <div>
          <CardTitle>Infrastructure Config</CardTitle>
          <CardDescription>Global OS parameters. Changes are synced to institutional memory instantly.</CardDescription>
        </div>
        <Badge variant="outline" className="flex items-center gap-1">
            <Save className={cn("h-3 w-3", autosaveStatus === 'saving' && "animate-pulse")} />
            {autosaveStatus === 'saving' ? 'Syncing...' : 'Synced'}
        </Badge>
      </CardHeader>
      <CardContent>
        <Form {...form}>
          <form className="space-y-8">
            <Card className="bg-primary/5 border-dashed border-primary/20">
                <CardHeader>
                    <CardTitle className="text-base flex items-center gap-2"><Sparkles className="text-primary h-4 w-4" /> Strategy Agent: Fee Advisor</CardTitle>
                </CardHeader>
                <CardContent>
                    <Button type="button" onClick={getFeeSuggestion} disabled={isLoadingSuggestion}>
                        {isLoadingSuggestion ? <Loader2 className="mr-2 animate-spin" /> : <Bot className="mr-2" />}
                        Run Predictive Market Analysis
                    </Button>
                    {suggestion && (
                        <Alert className="mt-4 border-primary/20">
                            <AlertTitle>Agent Insight</AlertTitle>
                            <AlertDescription>
                                <p className="mb-4 text-xs italic">"{suggestion.reasoning}"</p>
                                <div className="flex gap-8">
                                     <div><p className="text-[10px] font-bold uppercase opacity-60">Rec. Owner Fee</p><p className="text-xl font-bold">{suggestion.suggestedOwnerFee}%</p></div>
                                     <div><p className="text-[10px] font-bold uppercase opacity-60">Rec. Investor Fee</p><p className="text-xl font-bold">{suggestion.suggestedInvestorFee}%</p></div>
                                </div>
                                <Button size="sm" type="button" className="mt-4" onClick={() => handleApplyFees(suggestion.suggestedOwnerFee)}>Apply Recommendations</Button>
                            </AlertDescription>
                        </Alert>
                    )}
                </CardContent>
            </Card>

            <div className="grid md:grid-cols-2 gap-8">
                <div className="space-y-4">
                    <h3 className="text-xs font-bold uppercase tracking-widest text-muted-foreground">Commercial Parameters</h3>
                    <FormField control={form.control} name="aiMarkupMultiplier" render={({ field }) => (<FormItem><FormLabel>AI Monetisation Multiplier</FormLabel><FormControl><Input type="number" {...field} /></FormControl><FormDescription>Multiplier applied to actual AI provider cost (Default 3x).</FormDescription></FormItem>)} />
                    <FormField control={form.control} name="commissionRate" render={({ field }) => (<FormItem><FormLabel>Asset Success Fee (%)</FormLabel><FormControl><Input type="number" {...field} /></FormControl></FormItem>)} />
                </div>
                <div className="space-y-4">
                    <h3 className="text-xs font-bold uppercase tracking-widest text-muted-foreground">Compliance Guardrails</h3>
                    <FormField control={form.control} name="maxAiRiskScoreForAutoRelease" render={({ field }) => (<FormItem><FormLabel>Max Risk Score (Auto-Release)</FormLabel><FormControl><Input type="number" {...field} /></FormControl></FormItem>)} />
                    <FormField control={form.control} name="max_single_unverified_amount" render={({ field }) => (<FormItem><FormLabel>Max Unverified Threshold</FormLabel><FormControl><Input type="number" {...field} /></FormControl></FormItem>)} />
                </div>
            </div>
            
            <Separator />

            <FormField control={form.control} name="maintenanceMode" render={({ field }) => (
                <FormItem className="flex flex-row items-center justify-between rounded-lg border p-4 bg-secondary/10">
                    <div className="space-y-0.5"><FormLabel>Infrastructure Maintenance</FormLabel><FormDescription>Disables all public capital entry nodes.</FormDescription></div>
                    <FormControl><Switch checked={field.value} onCheckedChange={field.onChange} /></FormControl>
                </FormItem>
            )} />

            <Button type="button" disabled variant="secondary" className="w-full text-[10px] uppercase font-bold tracking-widest">Settings are managed by the Intelligence Layer</Button>
          </form>
        </Form>
      </CardContent>
    </Card>
  );
}
