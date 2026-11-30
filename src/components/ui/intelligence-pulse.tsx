'use client';

import React, { useEffect, useState } from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { ShieldCheck, Zap, Lock, Activity } from 'lucide-react';
import { cn } from '@/lib/utils';
import { motion } from "framer-motion";

/**
 * @fileOverview High-Contrast Intelligence Pulse HUD.
 * Redefined for absolute visibility of system nodes.
 */

export function IntelligencePulse() {
  const [latency, setLatency] = useState(12);

  useEffect(() => {
    const interval = setInterval(() => {
      setLatency(prev => Math.max(8, Math.min(25, prev + (Math.random() > 0.5 ? 1 : -1))));
    }, 3000);
    return () => clearInterval(interval);
  }, []);

  return (
    <Card className="bg-white dark:bg-slate-900 border-2 border-primary/20 shadow-2xl overflow-hidden rounded-none relative">
      <div className="scanning-line absolute inset-0 opacity-5 pointer-events-none"></div>
      <CardContent className="p-4 flex flex-col sm:flex-row items-center justify-between gap-6 relative z-10">
        <div className="flex items-center gap-5">
            <div className="relative flex h-10 w-10 items-center justify-center bg-primary text-white">
                <ShieldCheck className="h-6 w-6" />
            </div>
            <div className="space-y-1">
                <p className="text-[9px] font-black uppercase tracking-[0.2em] text-muted-foreground">Security Protocol</p>
                <div className="flex items-center gap-2">
                    <span className="text-xs font-black tracking-tight text-foreground uppercase">E2EE Node Active</span>
                    <Lock className="h-3 w-3 text-primary animate-pulse" />
                </div>
            </div>
        </div>

        <div className="hidden sm:block h-10 w-px bg-border" />

        <div className="flex items-center gap-8 w-full sm:w-auto justify-around sm:justify-end">
            <div className="flex flex-col items-end">
                <p className="text-[9px] font-black uppercase tracking-[0.2em] text-muted-foreground">Agent Latency</p>
                <div className="flex items-center gap-2">
                    <span className="text-sm font-mono font-black text-foreground">{latency}ms</span>
                    <Activity className="h-3.5 w-3.5 text-primary" />
                </div>
            </div>
            <div className="flex flex-col items-end border-l border-border pl-8">
                <p className="text-[9px] font-black uppercase tracking-[0.2em] text-muted-foreground">Infrastructure</p>
                <div className="flex items-center gap-2">
                    <span className="text-xs font-black text-green-600 uppercase">Optimal</span>
                    <div className="flex gap-0.5">
                        <div className="w-1 h-3 bg-green-600" />
                        <div className="w-1 h-3 bg-green-600" />
                        <div className="w-1 h-3 bg-green-600" />
                    </div>
                </div>
            </div>
        </div>
      </CardContent>
    </Card>
  );
}
