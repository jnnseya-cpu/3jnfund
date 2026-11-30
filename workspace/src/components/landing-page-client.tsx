'use client';

import React from "react";
import { useTranslation } from "react-i18next";
import Header from "@/components/header";
import Footer from "@/components/footer";
import { Button } from "@/components/ui/button";
import Link from "next/link";
import { useAuth } from "@/firebase";
import { Chatbot } from "@/components/chatbot";
import { Card, CardContent } from "@/components/ui/card";
import { Loader2 } from "lucide-react";
import type { Project } from "@/lib/types";

/**
 * @fileOverview Landing Page Client Orchestrator.
 * Handles the client-side state for the homepage Intelligence OS view.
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
    <div className="flex flex-col min-h-screen">
      <Header />
      <main className="flex-grow">
        {/* Hero Section - Intelligence OS Positioning */}
        <section className="py-20 md:py-32 bg-card">
          <div className="container mx-auto px-4 grid lg:grid-cols-2 gap-12 items-center">
            <div>
              <h1 className="text-4xl md:text-5xl font-extrabold leading-tight mb-4 text-primary">
                {t("headline", "AI-Powered Infrastructure for Global Capital.")}
              </h1>
              <p className="text-lg text-muted-foreground mb-8 max-w-2xl">
                {t("subtext", "3JN Fund is the live intelligence operating system connecting visionary entrepreneurs with data-driven global capital.")}
              </p>
              <div className="flex flex-wrap gap-4">
                  <Button asChild size="lg">
                      <Link href="/projects">
                          {t("explore", "Access Investment Intelligence")}
                      </Link>
                  </Button>
                  <Button asChild size="lg" variant="secondary">
                      <Link href="/dashboard/create-project">
                          {t("launch", "Deploy Your Infrastructure")}
                      </Link>
                  </Button>
              </div>
            </div>
            <div className="hidden lg:block">
               <div className="w-full rounded-2xl p-6 bg-gradient-to-br from-primary/10 to-secondary/10 shadow-lg border border-primary/20">
                  <div className="h-64 rounded-lg bg-gradient-to-br from-teal-600 to-blue-600 overflow-hidden flex items-center justify-center relative">
                    <div className="absolute inset-0 bg-[url('https://picsum.photos/seed/network/800/400')] opacity-20 mix-blend-overlay"></div>
                    <div className="text-white text-center px-6 relative z-10">
                      <h3 className="text-3xl font-bold">Predictive OS</h3>
                      <p className="mt-2 text-sm opacity-90 font-medium">
                        {t("Predictive Modeling & Agentic Diligence")}
                      </p>
                    </div>
                  </div>
                </div>
            </div>
          </div>
           {/* Live Operational Metrics */}
           <div className="container mx-auto px-4 mt-16">
              <Card className="border-primary/10 shadow-md">
                <CardContent className="p-6">
                   {!landingData ? (
                     <div className="flex justify-center items-center h-12">
                       <Loader2 className="h-6 w-6 animate-spin text-primary" />
                     </div>
                   ) : (
                     <div className="flex flex-wrap gap-x-8 gap-y-4 justify-around text-center">
                        <div className="flex flex-col">
                          <span className="text-3xl font-bold text-primary">🌍 {landingData.stats.countries}</span>
                          <span className="text-sm text-muted-foreground uppercase tracking-widest font-bold">Jurisdictions</span>
                        </div>
                        <div className="flex flex-col">
                          <span className="text-3xl font-bold text-primary">💰 ${landingData.stats.investedUSD}</span>
                          <span className="text-sm text-muted-foreground uppercase tracking-widest font-bold">Capital Deployed</span>
                        </div>
                        <div className="flex flex-col">
                          <span className="text-3xl font-bold text-primary">📈 {landingData.stats.projectsFunded}</span>
                          <span className="text-sm text-muted-foreground uppercase tracking-widest font-bold">Assets Funded</span>
                        </div>
                         <div className="flex flex-col">
                          <span className="text-3xl font-bold text-primary">👥 {landingData.stats.totalInvestors}</span>
                          <span className="text-sm text-muted-foreground uppercase tracking-widest font-bold">Intelligence Users</span>
                        </div>
                      </div>
                   )}
                </CardContent>
              </Card>
           </div>
        </section>
        {children}
      </main>
      <Footer />
      {user && !authLoading && <Chatbot />}
    </div>
  );
}
