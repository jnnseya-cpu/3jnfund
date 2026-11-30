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
    "51% ownership protection",
    "Agentic technical annex generation",
    "Predictive readiness score assessment",
    "Automated E2EE legal artifacting",
];

const investorFeatures = [
    "15% individual cap protection",
    "Equity share and royalty / revenue-share deals",
    "Predictive ROI & Risk analytics",
    "Regular revenue-share payments on royalty deals",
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
                <span className="text-xs font-bold">Operational Monetization V5 (Integer Core)</span>
            </motion.div>
            <h1 className="text-5xl md:text-7xl font-bold font-headline leading-none">The OS for <br /><span className="text-primary">Capital</span></h1>
            <p className="text-lg md:text-xl text-white/50 max-w-2xl mx-auto font-medium">
              3JN Smart Founder Protection Model™: Capitalization without displacement.
            </p>
          </div>
        </section>

        <section className="py-24 md:py-32">
            <div className="container mx-auto px-4">
                <div className="grid md:grid-cols-2 gap-12 max-w-6xl mx-auto">
                    <Card className="border-2 border-primary shadow-2xl bg-card flex flex-col h-full group">
                        <CardHeader className="p-10 border-b bg-secondary/5">
                            <div className="flex justify-between items-start mb-6">
                                <Cpu className="w-8 h-8 text-primary" />
                                <Badge className="bg-primary text-primary-foreground font-bold text-xs px-3 h-6">ASSET DEPLOYMENT</Badge>
                            </div>
                            <CardTitle className="text-3xl font-bold mb-2">Project Owners</CardTitle>
                            <CardDescription className="text-xs font-bold opacity-60">Success-based infrastructure deployment.</CardDescription>
                        </CardHeader>
                        <CardContent className="p-10 space-y-8 flex-grow">
                            <div className="space-y-1">
                                <div className="text-6xl font-bold">5%</div>
                                <div className="text-xs font-bold text-primary">Strategic Success</div>
                            </div>
                            <div className="p-4 bg-primary/5 border border-primary/10 mb-4">
                                <p className="text-xs font-bold text-primary mb-1">Founder Guard Active</p>
                                <p className="text-xs font-bold text-foreground">Founder retains 51% voting control. 100% funding access.</p>
                            </div>
                            <ul className="space-y-4 pt-4">
                                {ownerFeatures.map((feature) => (
                                    <li key={feature} className="flex items-center gap-3">
                                        <Check className="w-5 h-5 text-primary flex-shrink-0" />
                                        <span className="text-xs font-bold text-foreground/80">{feature}</span>
                                    </li>
                                ))}
                            </ul>
                        </CardContent>
                        <div className="p-10 pt-0">
                            <Button asChild size="lg" className="w-full h-14 bg-primary hover:bg-primary/90 text-primary-foreground font-bold text-xs shadow-xl shadow-primary/20">
                                <Link href="/signup">Initialize Deployment</Link>
                            </Button>
                        </div>
                    </Card>

                    <Card className="border border-primary/10 shadow-xl bg-card flex flex-col h-full group">
                        <CardHeader className="p-10 border-b bg-secondary/5">
                             <div className="flex justify-between items-start mb-6">
                                <ShieldCheck className="w-8 h-8 text-primary" />
                                <Badge variant="outline" className="border-primary/20 text-primary font-bold text-xs px-3 h-6">CAPITAL ALIGNMENT</Badge>
                            </div>
                            <CardTitle className="text-3xl font-bold mb-2">Investors</CardTitle>
                            <CardDescription className="text-xs font-bold opacity-60">High-alpha capital alignment.</CardDescription>
                        </CardHeader>
                        <CardContent className="p-10 space-y-8 flex-grow">
                             <div className="space-y-1">
                                <div className="text-6xl font-bold">2%</div>
                                <div className="text-xs font-bold text-primary">Analytics Processing</div>
                            </div>
                            <div className="p-4 bg-secondary border border-border mb-4">
                                <p className="text-xs font-bold opacity-40 mb-1">Anti-Manipulation protocol</p>
                                <p className="text-xs font-bold text-foreground">Single investor cap: 15%. Automated yield distribution.</p>
                            </div>
                            <ul className="space-y-4 pt-4">
                                {investorFeatures.map((feature) => (
                                    <li key={feature} className="flex items-center gap-3">
                                        <Check className="w-5 h-5 text-primary flex-shrink-0" />
                                        <span className="text-xs font-bold text-foreground/80">{feature}</span>
                                    </li>
                                ))}
                            </ul>
                        </CardContent>
                         <div className="p-10 pt-0">
                            <Button asChild size="lg" variant="outline" className="w-full h-14 border-2 border-primary/20 text-primary hover:bg-primary/5 font-bold text-xs">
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
