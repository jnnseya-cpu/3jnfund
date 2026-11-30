'use client';

import React from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { AlertCircle, CheckCircle2, TrendingUp, Info, Zap, ArrowRight, Bot } from 'lucide-react';
import { cn } from '@/lib/utils';
import { IntelligenceResponse } from '@/lib/types';
import { motion } from "framer-motion";

/**
 * @fileOverview High-Legibility Intelligence Output Component.
 * Optimized contrast for SIRR Protocol visibility (Integer Core).
 */

export function AIResponseBlock({ response }: { response: IntelligenceResponse }) {
  const confidenceColor = {
    High: 'bg-green-600',
    Medium: 'bg-amber-600',
    Low: 'bg-red-600'
  }[response.confidence];

  return (
    <motion.div
        initial={{ y: 20, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        className="group w-full"
    >
        <Card className="border-l-8 border-l-primary shadow-2xl overflow-hidden bg-white dark:bg-slate-950 border-t-0 border-r-0 border-b-0 rounded-none relative">
        <div className="absolute top-0 right-0 p-4 opacity-[0.03] pointer-events-none text-primary">
            <Bot size={150} />
        </div>
        <CardHeader className="flex flex-row items-center justify-between bg-slate-50 dark:bg-slate-900 py-4 px-8 border-b">
            <CardTitle className="text-[11px] font-black flex items-center gap-3 tracking-[0.25em] uppercase text-foreground">
            <Zap className="w-4 h-4 text-primary animate-pulse" />
            Strategic Intelligence Node
            </CardTitle>
            <Badge className={cn("text-[10px] font-black text-white rounded-none h-6 px-3", confidenceColor)}>
            {response.confidence} CONFIDENCE
            </Badge>
        </CardHeader>
        <CardContent className="pt-10 px-10 pb-10 space-y-10">
            <div className="grid md:grid-cols-2 gap-12 text-foreground">
            <section className="space-y-3">
                <h4 className="text-[10px] font-black uppercase tracking-[0.2em] text-primary flex items-center gap-2">
                <Info className="w-3.5 h-3.5" /> Situation Node
                </h4>
                <p className="text-sm leading-relaxed font-bold uppercase tracking-tight">{response.situation}</p>
            </section>
            
            <section className="space-y-3">
                <h4 className="text-[10px] font-black uppercase tracking-[0.2em] text-primary flex items-center gap-2">
                <TrendingUp className="w-3.5 h-3.5" /> Core Insight
                </h4>
                <p className="text-sm leading-relaxed font-bold uppercase tracking-tight">{response.insight}</p>
            </section>
            </div>

            <div className="p-6 bg-red-50 dark:bg-red-950/20 border-2 border-red-200 dark:border-red-900/30">
            <h4 className="text-[10px] font-black uppercase tracking-[0.2em] text-red-700 dark:text-red-400 flex items-center gap-2 mb-3">
                <AlertCircle className="w-4 h-4" /> Risk Telemetry
            </h4>
            <p className="text-xs text-red-800 dark:text-red-300 font-bold uppercase tracking-tight leading-relaxed">{response.risk}</p>
            </div>

            <div className="p-8 bg-slate-50 dark:bg-slate-900 border-2 border-primary/10">
            <h4 className="text-[10px] font-black uppercase tracking-[0.2em] text-primary flex items-center gap-2 mb-4">
                <CheckCircle2 className="w-4 h-4" /> Strategic Recommendation
            </h4>
            <p className="text-lg font-black text-foreground leading-tight tracking-tight uppercase italic">"{response.recommendation}"</p>
            
            <div className="mt-8 flex flex-col sm:flex-row sm:items-center justify-between pt-8 border-t border-border gap-6">
                <div className="flex items-center gap-4">
                    <div className="p-3 bg-primary text-white">
                        <ArrowRight className="w-5 h-5" />
                    </div>
                    <div className="space-y-1 text-foreground">
                        <span className="text-[9px] font-black uppercase tracking-widest opacity-60 block">Execute Next Node</span> 
                        <span className="text-sm font-black underline decoration-primary underline-offset-4 cursor-pointer hover:text-primary transition-colors uppercase tracking-widest">{response.nextAction}</span>
                    </div>
                </div>
                {response.deadline && (
                <div className="bg-[#020617] text-white px-4 py-2 font-black text-[10px] uppercase tracking-[0.25em] border-l-4 border-l-primary shadow-xl">
                    WINDOW: {response.deadline}
                </div>
                )}
            </div>
            </div>
        </CardContent>
        </Card>
    </motion.div>
  );
}
