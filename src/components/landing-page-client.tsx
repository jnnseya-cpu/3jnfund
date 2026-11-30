'use client';

import React from "react";
import { useTranslation } from "react-i18next";
import Header from "@/components/header";
import Footer from "@/components/footer";
import { Button } from "@/components/ui/button";
import Link from "next/link";
import { useAuth } from "@/lib/auth";
import { Chatbot } from "@/components/chatbot";
import { Card, CardContent } from "@/components/ui/card";
import { Loader2, Zap, ShieldCheck, Globe, Cpu } from "lucide-react";
import type { Project } from "@/lib/types";
import { motion } from "framer-motion";
import { IntelligencePulse } from "@/components/ui/intelligence-pulse";

/**
 * @fileOverview High-Contrast Cinematic OS Entry Point.
 * Calibrated backgrounds and typography for 100% visibility.
 */

interface LandingData {
  stats: {
    countries: number;
    investedUSD: string;
    projectsFunded: number;
    totalInvestors: number;
  };
  testimonials: {
    name: string;
    role: string;
    quote: string;
    imageId: string;
  }[];
}

interface LandingPageClientProps {
  projects: Project[];
  landingData: LandingData;
  children: React.ReactNode;
}

export function LandingPageClient({ landingData, children }: LandingPageClientProps) {
  const { t } = useTranslation();
  const { user, loading: authLoading } = useAuth();

  return (
    <div className="flex flex-col min-h-screen bg-background">
      <Header />
      <main className="flex-grow">
        {/* Institutional Hero Section */}
        <section className="relative min-h-[85vh] flex items-center overflow-hidden bg-[#020617]">
          {/* Subtle Background Node */}
          <motion.div 
            initial={{ scale: 1.05, opacity: 0 }}
            animate={{ scale: 1, opacity: 0.2 }}
            transition={{ duration: 15, repeat: Infinity, repeatType: "reverse" }}
            className="absolute inset-0 z-0 bg-[url('https://images.unsplash.com/photo-1451187580459-43490279c0fa?q=80&w=2072&auto=format&fit=crop')] bg-cover bg-center"
          />
          <div className="absolute inset-0 z-10 bg-gradient-to-r from-[#020617] via-[#020617]/90 to-transparent"></div>
          
          <div className="container mx-auto px-6 relative z-20">
            <div className="max-w-3xl space-y-8">
              <motion.div
                initial={{ x: -20, opacity: 0 }}
                animate={{ x: 0, opacity: 1 }}
                className="inline-flex items-center gap-2 px-4 py-1.5 bg-primary text-white font-black text-[10px] uppercase tracking-[0.25em]"
              >
                <Zap className="w-3.5 h-3.5" />
                Core Intelligence Online
              </motion.div>

              <motion.h1 
                initial={{ y: 20, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                transition={{ delay: 0.2 }}
                className="text-6xl md:text-8xl font-black text-white leading-[0.85] tracking-tighter uppercase"
              >
                The OS for <br />
                <span className="text-primary">Global Capital</span>
              </motion.h1>

              <motion.p 
                initial={{ y: 20, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                transition={{ delay: 0.4 }}
                className="text-xl md:text-2xl text-white/90 font-bold max-w-xl leading-relaxed uppercase tracking-tight"
              >
                3JN Fund is the hardened intelligence layer connecting institutional ventures with data-driven capital nodes.
              </motion.p>

              <motion.div 
                initial={{ y: 20, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                transition={{ delay: 0.6 }}
                className="flex flex-wrap gap-4 pt-6"
              >
                  <Button asChild size="lg" className="h-16 px-10 font-black uppercase tracking-widest bg-primary hover:bg-primary/90 text-white rounded-none shadow-2xl">
                      <Link href="/projects">Discover Assets</Link>
                  </Button>
                  <Button asChild size="lg" variant="outline" className="h-16 px-10 font-black uppercase tracking-widest border-2 border-white/40 text-white hover:bg-white/10 rounded-none backdrop-blur-md">
                      <Link href="/dashboard/create-project">Deploy Node</Link>
                  </Button>
              </motion.div>
            </div>

            <div className="mt-24 max-w-xl">
                <IntelligencePulse />
            </div>
          </div>
        </section>

        {/* Live Operational Metrics */}
        <section className="bg-white dark:bg-slate-950 py-16 border-b border-border shadow-sm">
           <div className="container mx-auto px-6">
              {!landingData ? (
                <div className="flex justify-center p-8"><Loader2 className="animate-spin text-primary" /></div>
              ) : (
                <div className="grid grid-cols-2 md:grid-cols-4 gap-12 divide-x-0 md:divide-x border-border">
                    {[
                      { icon: Globe, label: "Jurisdictions", value: landingData.stats.countries },
                      { icon: Zap, label: "Capital Ingested", value: `$${landingData.stats.investedUSD}` },
                      { icon: ShieldCheck, label: "Verified Assets", value: landingData.stats.projectsFunded },
                      { icon: Cpu, label: "Total Nodes", value: landingData.stats.totalInvestors }
                    ].map((stat, i) => (
                      <div key={i} className="md:pl-12 first:pl-0 space-y-2 text-center md:text-left">
                        <div className="flex items-center gap-2 text-primary justify-center md:justify-start">
                          <stat.icon className="w-4 h-4" />
                          <span className="text-[10px] font-black uppercase tracking-[0.2em]">{stat.label}</span>
                        </div>
                        <p className="text-4xl font-black tracking-tighter text-foreground">{stat.value}</p>
                      </div>
                    ))}
                </div>
              )}
           </div>
        </section>

        <div className="bg-background relative">
            {children}
        </div>
      </main>
      <Footer />
      {user && !authLoading && <Chatbot />}
    </div>
  );
}
