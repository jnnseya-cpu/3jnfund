'use client';

import Header from "@/components/header";
import Footer from "@/components/footer";
import { useEffect, useState } from "react";
import { ShieldAlert, Zap } from "lucide-react";
import { Button } from "@/components/ui/button";
import Link from "next/link";

/**
 * @fileOverview Intelligence OS Terms of Service (Integer Core).
 * Standardizing the Sovereign Capital Deployment Protocol with zero decimals.
 */

export default function TermsOfServicePage() {
  const [lastUpdated, setLastUpdated] = useState('');

  useEffect(() => {
    setLastUpdated(new Date().toLocaleDateString());
  }, []);

  return (
    <div className="flex flex-col min-h-screen bg-[#F8FAFC]">
      <Header />
      <main className="flex-grow container mx-auto px-4 py-20">
        <div className="max-w-4xl mx-auto prose max-w-none">
          <div className="text-center mb-16 space-y-4">
             <h1 className="text-5xl font-black font-headline uppercase tracking-tighter text-primary !mb-0">OS Terms of Service</h1>
             <p className="text-muted-foreground font-bold uppercase tracking-widest text-xs opacity-60">Sovereign Deployment Protocol V5 | Last Sync: {lastUpdated || '...'}</p>
          </div>

          <div className="p-8 bg-amber-50 border-2 border-amber-200 dark:bg-amber-950 dark:border-amber-900 not-prose mb-12">
            <div className="flex gap-4 items-start text-amber-800 dark:text-amber-300">
                <ShieldAlert className="h-6 w-6 flex-shrink-0" />
                <div className="space-y-2">
                    <p className="text-sm font-black uppercase tracking-widest">Mandatory Intelligence Acknowledgment</p>
                    <p className="text-xs font-medium leading-relaxed uppercase">
                        Access to the 3JN Intelligence Layer constitutes a formal agreement to the Sovereign Capital Framework. AI-driven recommendations and financial nodes operate strictly as integers (No Decimals).
                    </p>
                </div>
            </div>
          </div>

          <h2 className="text-2xl font-black uppercase tracking-tighter border-b-2 border-primary/10 pb-4">1. The 3JN Smart Founder Protection Model™</h2>
          <p className="font-medium text-foreground/80 leading-loose">
            The Platform operates under a strict **Integer Sovereignty Logic**. By initializing a project node, you agree to the following mandatory governance parameters:
          </p>
          <ul className="font-medium space-y-2">
            <li><strong>Founder Control:</strong> The primary project founder must retain a minimum of 51% voting control node at all times.</li>
            <li><strong>Investor Ceiling:</strong> Collective investor participation is mathematically capped at 49% of total equity units.</li>
            <li><strong>Individual Cap:</strong> No single investor node may exceed 15% ownership.</li>
          </ul>

          <h2 className="text-2xl font-black uppercase tracking-tighter border-b-2 border-primary/10 pb-4 mt-12">2. Sovereign ACU Framework</h2>
          <p className="font-medium text-foreground/80 leading-loose">
            Strategic agentic tasks are monetised via whole-number AI Credit Units (ACUs). 
          </p>
          <ul className="font-medium">
            <li><strong>Standardised Packages:</strong> £10, £20, £30 Nodes.</li>
            <li><strong>Precision Rounding:</strong> All capital mutations are rounded to the nearest whole currency node. Decimal fractions are suppressed.</li>
          </ul>

          <h2 className="text-2xl font-black uppercase tracking-tighter border-b-2 border-primary/10 pb-4 mt-12">3. Institutional Fee Nodes</h2>
          <ul className="font-medium">
            <li><strong>Owner Success Fee:</strong> A 5% strategic node is added to the base capital request as an integer.</li>
            <li><strong>Investor Processing Fee:</strong> A 2% transaction node is collected as an integer at the point of capital commitment node.</li>
          </ul>

          <div className="mt-20 flex flex-col md:flex-row gap-8 items-center justify-between p-10 bg-[#020617] text-white border-l-8 border-primary">
              <div className="space-y-2">
                  <h4 className="text-xs font-black uppercase tracking-[0.3em] text-primary">System Integrity Status</h4>
                  <p className="text-[10px] font-bold text-white/40 uppercase tracking-widest">Protocol V5 (Integer Core) Active</p>
              </div>
              <Button asChild size="lg" className="rounded-none bg-primary text-white font-black uppercase text-xs tracking-widest px-10">
                  <Link href="/signup">Acknowledge & Initialize</Link>
              </Button>
          </div>
        </div>
      </main>
      <Footer />
    </div>
  );
}
