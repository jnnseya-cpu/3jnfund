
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

export function LandingPageClient({ projects, landingData, children }: LandingPageClientProps) {
  const { t } = useTranslation();
  const { user, loading: authLoading } = useAuth();

  return (
    <div className="flex flex-col min-h-screen">
      <Header />
      <main>
        {/* Hero Section */}
        <section className="py-20 md:py-32 bg-card">
          <div className="container mx-auto px-4 grid lg:grid-cols-2 gap-12 items-center">
            <div>
              <h1 className="text-4xl md:text-5xl font-extrabold leading-tight mb-4 text-primary">
                {t("headline", "Invest in the Future You Believe In.")}
              </h1>
              <p className="text-lg text-muted-foreground mb-8 max-w-2xl">
                {t("subtext", "Discover and invest in a diverse range of innovative projects from visionary entrepreneurs worldwide.")}
              </p>
              <div className="flex flex-wrap gap-4">
                  <Button asChild size="lg">
                      <Link href="/projects">
                          {t("explore", "Explore Investment Opportunities")}
                      </Link>
                  </Button>
                  <Button asChild size="lg" variant="secondary">
                      <Link href="/dashboard/create-project">
                          {t("launch", "Launch Your Campaign")}
                      </Link>
                  </Button>
              </div>
            </div>
            <div className="hidden lg:block">
               <div className="w-full rounded-2xl p-6 bg-gradient-to-br from-primary/10 to-secondary/10 shadow-lg">
                  <div className="h-64 rounded-lg bg-gradient-to-br from-blue-500 to-teal-500 dark:from-blue-700 dark:to-teal-700 overflow-hidden flex items-center justify-center">
                    <div className="text-white text-center px-6">
                      <h3 className="text-3xl font-bold">AI-Powered Funding</h3>
                      <p className="mt-2 text-sm opacity-90">
                        {t("AI-powered forecasting and investor insights")}
                      </p>
                    </div>
                  </div>
                </div>
            </div>
          </div>
           {/* Mini stats */}
           <div className="container mx-auto px-4 mt-16">
              <Card>
                <CardContent className="p-6">
                   {!landingData ? (
                     <div className="flex justify-center items-center h-12">
                       <Loader2 className="h-6 w-6 animate-spin text-primary" />
                     </div>
                   ) : (
                     <div className="flex flex-wrap gap-x-8 gap-y-4 justify-around text-center">
                        <div className="flex flex-col">
                          <span className="text-3xl font-bold text-primary">🌍 {landingData.stats.countries}</span>
                          <span className="text-sm text-muted-foreground">Countries</span>
                        </div>
                        <div className="flex flex-col">
                          <span className="text-3xl font-bold text-primary">💰 ${landingData.stats.investedUSD}</span>
                          <span className="text-sm text-muted-foreground">Invested</span>
                        </div>
                        <div className="flex flex-col">
                          <span className="text-3xl font-bold text-primary">📈 {landingData.stats.projectsFunded}</span>
                          <span className="text-sm text-muted-foreground">Projects Funded</span>
                        </div>
                         <div className="flex flex-col">
                          <span className="text-3xl font-bold text-primary">👥 {landingData.stats.totalInvestors}</span>
                          <span className="text-sm text-muted-foreground">Investors</span>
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
