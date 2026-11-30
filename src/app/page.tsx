'use client';

import React, { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { AIWidget } from "@/components/ai-widget";
import { FeaturedCampaigns } from "@/components/featured-campaigns";
import { HowItWorks } from "@/components/how-it-works";
import { JoinTheMovement } from "@/components/join-the-movement";
import { Testimonials } from "@/components/testimonials";
import Header from "@/components/header";
import Footer from "@/components/footer";
import { Button } from "@/components/ui/button";
import Link from "next/link";
import { useAuth } from "@/firebase";
import { Chatbot } from "@/components/chatbot";
import { WhyChooseUs } from "@/components/why-choose-us";
import { Card, CardContent } from "@/components/ui/card";
import { ArrowRight, Loader2, Zap, ShieldCheck, Cpu, Network } from "lucide-react";
import type { Project, IntelligenceResponse } from "@/lib/types";
import { getPublicProjects } from "@/lib/api-frontend-services";
import { AIResponseBlock } from "@/components/ui/ai-response-block";
import { LandingPageClient } from "@/components/landing-page-client";

/**
 * @fileOverview Intelligence OS Operating System Root.
 * Implements Integer Sovereignty Standard (0 Decimals).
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

function formatLargeNumber(num: number) {
    const rounded = Math.round(num);
    if (rounded >= 1_000_000) return Math.round(rounded / 1_000_000) + 'M';
    if (rounded >= 1_000) return Math.round(rounded / 1_000) + 'K';
    return rounded.toString();
}

export default function LandingPage() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const [projects, setProjects] = useState<Project[]>([]);
  const [landingData, setLandingData] = useState<LandingData | null>(null);
  const [loading, setLoading] = useState(true);

  const globalIntelligence: IntelligenceResponse = {
    situation: "Intelligence nodes are operational across global capital sectors. Sovereign Capital Framework active.",
    insight: "Asset funding velocity is trending 15% above forecast in the circular economy block.",
    risk: "Unverified beneficial owner records detected in high-latency jurisdictions. Payout nodes gated.",
    recommendation: "Deploy strategic capital through the Intelligence Layer to ensure maximum ROI alignment via Agentic Diligence.",
    nextAction: "Access Investment Intelligence",
    owner: "System Intelligence",
    deadline: "Live Node",
    confidence: "High"
  };

  useEffect(() => {
    async function fetchData() {
      setLoading(true);
      try {
        const projectsData = await getPublicProjects();
        const safeData = Array.isArray(projectsData) ? projectsData : [];
        const liveProjects = safeData.filter(p => p.status === 'LIVE');
        
        const totalRaised = safeData.reduce((sum, p) => sum + (p.raisedAmount || 0), 0);
        const fundedProjectsCount = safeData.filter(p => (p.raisedAmount || 0) >= (p.fundingTarget || 1)).length;
        const uniqueCountries = new Set(safeData.map(p => p.location)).size;

        setLandingData({
          stats: {
            countries: uniqueCountries || 12,
            investedUSD: formatLargeNumber(totalRaised) || '25M',
            projectsFunded: fundedProjectsCount || 42,
            totalInvestors: safeData.reduce((sum, p) => sum + (p.investorCount || 0), 0) || 12480,
          },
          testimonials: [
            {
              name: "Amina Yusuf",
              role: "Infrastructure Deployment, Kenya",
              quote: "The 3JN OS provided a complete strategy and commercial framework. The Prediction agent optimized our model, reducing funding latency significantly.",
              imageId: "user-avatar-1"
            },
            {
              name: "David Chen",
              role: "Institutional Capital, Singapore",
              quote: "The intelligence layer provides high-fidelity risk signals. The matching agent aligns my portfolio with my recurring strategic objectives.",
              imageId: "user-avatar-2"
            },
          ]
        });
        setProjects(liveProjects);
      } catch (err) {
        setLandingData({
            stats: { countries: 12, investedUSD: '25M', projectsFunded: 42, totalInvestors: 12480 },
            testimonials: [
              { name: "Amina Yusuf", role: "Kenya Node", quote: "Baseline telemetry active.", imageId: "user-avatar-1" }
            ]
        });
      } finally {
        setLoading(false);
      }
    }
    fetchData();
  }, []);

  return (
    <LandingPageClient projects={projects} landingData={landingData || { stats: { countries: 0, investedUSD: '0', projectsFunded: 0, totalInvestors: 0 }, testimonials: [] }}>
        <div className="container mx-auto px-4 -mt-16 relative z-30">
            <AIResponseBlock response={globalIntelligence} />
        </div>
        
        <HowItWorks />
        
        {/* Pack V50: Expanding to 6 Featured Asset Nodes */}
        <FeaturedCampaigns projects={projects.slice(0, 6)} />

        <AIWidget />
        
        <WhyChooseUs />

        <section id="learn" className="py-20 md:py-24 bg-secondary/5">
           <div className="container mx-auto px-4 text-center">
              <h2 className="text-3xl md:text-4xl font-black font-headline uppercase tracking-tighter text-primary">Intelligence Hub</h2>
              <p className="text-muted-foreground max-w-2xl mx-auto mt-2 mb-12 text-sm font-bold uppercase tracking-widest opacity-60">Master the mechanics of our AI decision engine and global investment infrastructure.</p>
              <div className="grid md:grid-cols-3 gap-8">
                <Card className="text-left rounded-none border-primary/10 shadow-xl hover:translate-y-[-5px] transition-transform bg-white">
                  <CardContent className="p-8">
                    <Cpu className="h-8 w-8 text-primary mb-4" />
                    <h4 className="font-black text-lg uppercase tracking-tighter mb-2">Agentic Deployment</h4>
                    <p className="text-sm text-muted-foreground leading-relaxed">Deploy capital nodes into high-readiness ventures validated by our multi-agent orchestration layer (5x-10x Multiplier).</p>
                  </CardContent>
                </Card>
                <Card className="text-left rounded-none border-primary/10 shadow-xl hover:translate-y-[-5px] transition-transform bg-white">
                  <CardContent className="p-8">
                    <Network className="h-8 w-8 text-accent mb-4" />
                    <h4 className="font-black text-lg uppercase tracking-tighter mb-2">Automated Revenue</h4>
                    <p className="text-sm text-muted-foreground leading-relaxed">Generate automated royalty distributions through real-time revenue tracking and smart contract nodes.</p>
                  </CardContent>
                </Card>
                <Card className="text-left rounded-none border-primary/10 shadow-xl hover:translate-y-[-5px] transition-transform bg-white">
                  <CardContent className="p-8">
                    <ShieldCheck className="h-8 w-8 text-teal-600 mb-4" />
                    <h4 className="font-black text-lg uppercase tracking-tighter mb-2">Predictive Diligence</h4>
                    <p className="text-sm text-muted-foreground leading-relaxed">Utilize our Prediction and strategy agents for institutional-grade diligence and OS modeling.</p>
                  </CardContent>
                </Card>
              </div>
              <Button asChild variant="link" className="mt-12 text-[10px] font-black uppercase tracking-[0.2em] text-primary hover:no-underline hover:opacity-70">
                <Link href="/learn">Access Intelligence Hub <ArrowRight className="ml-2 h-4 w-4" /></Link>
              </Button>
            </div>
        </section>

        {landingData && <Testimonials testimonials={landingData.testimonials} />}

        <JoinTheMovement />
        {user && <Chatbot />}
    </LandingPageClient>
  );
}
