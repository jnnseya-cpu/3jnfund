'use client';

import Header from "@/components/header";
import Footer from "@/components/footer";
import { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ShieldCheck, Zap, Info, Target, Scale } from "lucide-react";
import { formatCurrency } from "@/lib/utils";

/**
 * @fileOverview Intelligence OS Fee Protocol (Integer Core).
 * Enforces the 3JN Smart Founder Protection Model™ whole-number standards.
 */

export default function FeePolicyPage() {
  const [lastUpdated, setLastUpdated] = useState('');

  useEffect(() => {
    setLastUpdated(new Date().toLocaleDateString());
  }, []);

  return (
    <div className="flex flex-col min-h-screen bg-[#F8FAFC]">
      <Header />
      <main className="flex-grow container mx-auto px-4 py-20">
        <div className="max-w-4xl mx-auto space-y-12">
          <div className="text-center space-y-4">
            <h1 className="text-5xl font-black font-headline uppercase tracking-tighter text-primary">Operational Fee Protocol</h1>
            <p className="text-muted-foreground font-bold uppercase tracking-widest text-xs opacity-60">Integer Sovereignty Standard | Last Sync: {lastUpdated || '...'}</p>
          </div>

          <Card className="rounded-none border-primary/20 shadow-2xl overflow-hidden bg-white">
            <CardHeader className="bg-primary/5 border-b py-6 px-10">
                <CardTitle className="text-sm font-black uppercase tracking-[0.3em] flex items-center gap-2">
                    <ShieldCheck className="w-5 h-5 text-primary" /> Institutional Math Standard
                </CardTitle>
            </CardHeader>
            <CardContent className="p-10 prose max-w-none prose-sm font-medium leading-relaxed text-foreground/80">
                <p className="text-base font-bold text-foreground">
                    All financial mutations within the 3JN Intelligence OS adhere to the <span className="text-primary text-lg">Integer Sovereignty Policy</span>. 
                    Calculations are strictly rounded to the <span className="underline decoration-primary decoration-2">nearest whole currency node</span> to ensure absolute capital velocity and no-friction reporting.
                </p>
                
                <h2 className="text-xl font-black uppercase tracking-tighter mt-12 mb-6 border-b-2 border-primary/10 pb-2">1. Infrastructure Node: Project Owners</h2>
                <div className="bg-secondary/20 p-6 border-l-4 border-l-primary mb-6">
                    <h3 className="text-sm font-black uppercase tracking-widest mb-2 flex items-center gap-2">
                        <Zap className="w-4 h-4 text-primary" /> 5% Strategic Success Fee
                    </h3>
                    <p>The OS applies a 5% success fee node to all successfully capitalized assets. This is automatically added to the public funding target as a whole integer.</p>
                    <div className="mt-4 p-4 bg-white border border-primary/10 rounded">
                        <p className="text-xs font-black uppercase tracking-widest text-muted-foreground mb-2">Deployment Example:</p>
                        <ul className="list-none pl-0 space-y-1 text-sm font-bold">
                            <li>Base Capital Request: <span className="text-foreground">£1,000</span></li>
                            <li>Strategic Fee (5%): <span className="text-primary">+£50</span></li>
                            <li className="pt-2 border-t mt-2">Public Asset Target: <span className="text-primary text-xl">£1,050</span></li>
                        </ul>
                    </div>
                </div>

                <h2 className="text-xl font-black uppercase tracking-tighter mt-12 mb-6 border-b-2 border-primary/10 pb-2">2. Capital Node: Investors</h2>
                <div className="bg-secondary/20 p-6 border-l-4 border-l-accent mb-6">
                    <h3 className="text-sm font-black uppercase tracking-widest mb-2 flex items-center gap-2">
                        <Target className="w-4 h-4 text-accent" /> 2% Transaction Processing Fee
                    </h3>
                    <p>A 2% processing fee node is applied at the point of capital commitment. This fee is rounded to the nearest integer to ensure clean capital transit.</p>
                    <div className="mt-4 p-4 bg-white border border-accent/10 rounded">
                        <p className="text-xs font-black uppercase tracking-widest text-muted-foreground mb-2">Commitment Example:</p>
                        <ul className="list-none pl-0 space-y-1 text-sm font-bold">
                            <li>Capital Committed: <span className="text-foreground">£100</span></li>
                            <li>Processing Fee (2%): <span className="text-accent">+£2</span></li>
                            <li className="pt-2 border-t mt-2">Total Node Commitment: <span className="text-accent text-lg">£102</span></li>
                        </ul>
                    </div>
                </div>

                <h2 className="text-xl font-black uppercase tracking-tighter mt-12 mb-6 border-b-2 border-primary/10 pb-2">3. Founder Protection Model (51/49)</h2>
                <div className="p-6 bg-slate-50 border-2 border-dashed border-primary/20 mb-6">
                    <div className="flex items-center gap-2 mb-4">
                        <Scale className="text-primary" />
                        <h3 className="text-sm font-black uppercase tracking-widest">Sovereignty Guard</h3>
                    </div>
                    <p className="text-xs font-bold leading-relaxed uppercase">
                        The 3JN Smart Founder Protection Model™ enforces a <span className="text-primary">51% minimum founder ownership</span>. Investors collectively fund 100% of capital needs but are capped at a <span className="text-primary">49% collective equity ceiling</span>. No single investor node can exceed 15%. All participation percentages are reflected as whole integers.
                    </p>
                </div>

                <h2 className="text-xl font-black uppercase tracking-tighter mt-12 mb-6 border-b-2 border-primary/10 pb-2">4. Strategic ACU Monetization</h2>
                <p>Advanced intelligence nodes utilize **AI Credit Units (ACUs)**. Operational node packages are whole-integer nodes:</p>
                <ul className="list-disc pl-5 font-bold text-sm space-y-2 mt-4">
                    <li><span className="text-primary">Node 1:</span> £10 → 1,000 ACU (Baseline)</li>
                    <li><span className="text-primary">Node 2:</span> £20 → 2,200 ACU (10% Alpha Bonus)</li>
                    <li><span className="text-primary">Node 3:</span> £30 → 3,520 ACU (17.3% Institutional Bonus)</li>
                </ul>

                <div className="mt-12 p-8 bg-[#020617] text-white space-y-4">
                    <div className="flex items-center gap-3">
                        <Info className="text-primary" />
                        <h4 className="text-xs font-black uppercase tracking-[0.2em]">Compliance Advisory</h4>
                    </div>
                    <p className="text-xs font-medium opacity-60 leading-relaxed uppercase">
                        All financial nodes are strictly integers. Decimal fractions are suppressed at the OS engine level. Manual override is restricted to Root Admin nodes.
                    </p>
                </div>
            </CardContent>
          </Card>
        </div>
      </main>
      <Footer />
    </div>
  );
}
