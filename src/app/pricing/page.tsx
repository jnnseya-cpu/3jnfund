'use client';

import Header from "@/components/header";
import Footer from "@/components/footer";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Check, Zap, ShieldCheck, Cpu } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import Link from "next/link";
import { motion } from "framer-motion";

/**
 * @fileOverview Institutional Pricing & Sovereign Capitalization (Integer Core).
 * Reflects the 3JN Smart Founder Protection Model™ whole-number standards.
 */

const ownerFeatures = [
    "Sovereign 51% ownership protection",
    "Agentic technical annex generation",
    "Predictive readiness score assessment",
    "Automated E2EE legal artifacting",
];

const investorFeatures = [
    "15% individual node cap protection",
    "Hybrid ROI (Equity + Profit Share)",
    "Predictive ROI & Risk telemetry",
    "Automated royalty distribution node",
];

export default function PricingPage() {
  return (
    <div className="flex flex-col min-h-screen bg-[#F8FAFC]">
      <Header />
      <main className="flex-grow">
        <section className="py-24 md:py-32 bg-[#020617] text-white relative overflow-hidden">
          <div className="absolute inset-0 bg-gradient-to-br from-primary/20 to-transparent opacity-30"></div>
          <div className="container mx-auto px-4 text-center relative z-10 space-y-6">
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-primary/20 border border-primary/30 text-primary-foreground/90 mb-4">
                <Zap className="w-3 h-3 text-primary" />
                <span className="text-[9px] font-black uppercase tracking-[0.2em]">Operational Monetization V5 (Integer Core)</span>
            </motion.div>
            <h1 className="text-5xl md:text-7xl font-black font-headline uppercase tracking-tighter leading-none">The OS for <br /><span className="text-primary">Sovereign Capital</span></h1>
            <p className="text-lg md:text-xl text-white/50 max-w-2xl mx-auto font-medium">
              3JN Smart Founder Protection Model™: Capitalization without displacement.
            </p>
          </div>
        </section>

        <section className="py-24 md:py-32">
            <div className="container mx-auto px-4">
                <div className="grid md:grid-cols-2 gap-12 max-w-6xl mx-auto">
                    <Card className="rounded-none border-2 border-primary shadow-2xl bg-white flex flex-col h-full group">
                        <CardHeader className="p-10 border-b bg-secondary/5">
                            <div className="flex justify-between items-start mb-6">
                                <Cpu className="w-8 h-8 text-primary" />
                                <Badge className="rounded-none bg-primary text-white font-black text-[10px] uppercase tracking-widest px-3 h-6">ASSET DEPLOYMENT</Badge>
                            </div>
                            <CardTitle className="text-3xl font-black uppercase tracking-tighter mb-2">Project Owners</CardTitle>
                            <CardDescription className="text-xs font-bold uppercase tracking-widest opacity-60">Success-based infrastructure deployment.</CardDescription>
                        </CardHeader>
                        <CardContent className="p-10 space-y-8 flex-grow">
                            <div className="space-y-1">
                                <div className="text-6xl font-black tracking-tighter">5%</div>
                                <div className="text-[10px] font-black uppercase tracking-[0.2em] text-primary">Strategic Success Node</div>
                            </div>
                            <div className="p-4 bg-primary/5 border border-primary/10 rounded-none mb-4">
                                <p className="text-[9px] font-black uppercase tracking-widest text-primary mb-1">Founder Guard Active</p>
                                <p className="text-[11px] font-bold text-foreground">Founder retains 51% voting control. 100% funding node access.</p>
                            </div>
                            <ul className="space-y-4 pt-4">
                                {ownerFeatures.map((feature) => (
                                    <li key={feature} className="flex items-center gap-3">
                                        <Check className="w-5 h-5 text-primary flex-shrink-0" />
                                        <span className="text-xs font-bold uppercase tracking-tight text-foreground/80">{feature}</span>
                                    </li>
                                ))}
                            </ul>
                        </CardContent>
                        <div className="p-10 pt-0">
                            <Button asChild size="lg" className="w-full h-14 rounded-none bg-primary hover:bg-primary/90 text-white font-black uppercase text-xs tracking-widest shadow-xl shadow-primary/20">
                                <Link href="/signup">Initialize Deployment</Link>
                            </Button>
                        </div>
                    </Card>

                    <Card className="rounded-none border border-primary/10 shadow-xl bg-white flex flex-col h-full group">
                        <CardHeader className="p-10 border-b bg-secondary/5">
                             <div className="flex justify-between items-start mb-6">
                                <ShieldCheck className="w-8 h-8 text-primary" />
                                <Badge variant="outline" className="rounded-none border-primary/20 text-primary font-black text-[10px] uppercase tracking-widest px-3 h-6">CAPITAL ALIGNMENT</Badge>
                            </div>
                            <CardTitle className="text-3xl font-black uppercase tracking-tighter mb-2">Investors</CardTitle>
                            <CardDescription className="text-xs font-bold uppercase tracking-widest opacity-60">High-alpha capital alignment.</CardDescription>
                        </CardHeader>
                        <CardContent className="p-10 space-y-8 flex-grow">
                             <div className="space-y-1">
                                <div className="text-6xl font-black tracking-tighter">2%</div>
                                <div className="text-[10px] font-black uppercase tracking-[0.2em] text-primary">Telemetry Processing Node</div>
                            </div>
                            <div className="p-4 bg-secondary border border-border rounded-none mb-4">
                                <p className="text-[9px] font-black uppercase tracking-widest opacity-40 mb-1">Anti-Manipulation protocol</p>
                                <p className="text-[11px] font-bold text-foreground">Single investor cap: 15%. Automated yield node distribution.</p>
                            </div>
                            <ul className="space-y-4 pt-4">
                                {investorFeatures.map((feature) => (
                                    <li key={feature} className="flex items-center gap-3">
                                        <Check className="w-5 h-5 text-primary flex-shrink-0" />
                                        <span className="text-xs font-bold uppercase tracking-tight text-foreground/80">{feature}</span>
                                    </li>
                                ))}
                            </ul>
                        </CardContent>
                         <div className="p-10 pt-0">
                            <Button asChild size="lg" variant="outline" className="w-full h-14 rounded-none border-2 border-primary/20 text-primary hover:bg-primary/5 font-black uppercase text-xs tracking-widest">
                                <Link href="/projects">Access Asset Discovery</Link>
                            </Button>
                        </div>
                    </Card>
                </div>
            </div>
        </section>

      </main>
      <Footer />
    </div>
  );
}
