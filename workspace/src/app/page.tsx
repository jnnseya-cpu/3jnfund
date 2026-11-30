'use server';

import React from "react";
import { AIWidget } from "@/components/ai-widget";
import { FeaturedCampaigns } from "@/components/featured-campaigns";
import { HowItWorks } from "@/components/how-it-works";
import { JoinTheMovement } from "@/components/join-the-movement";
import { Testimonials } from "@/components/testimonials";
import { WhyChooseUs } from "@/components/why-choose-us";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { ArrowRight, Cpu, Network, ShieldCheck } from "lucide-react";
import Link from "next/link";
import type { Project } from "@/lib/types";
import { getPublicProjects } from "@/lib/api-frontend-services";
import { LandingPageClient } from "@/components/landing-page-client";

/**
 * @fileOverview Intelligence Operating System Root.
 * Server component responsible for high-velocity data ingestion.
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
    if (num >= 1_000_000) {
        return (num / 1_000_000).toFixed(1) + 'M';
    }
    if (num >= 1_000) {
        return (num / 1_000).toFixed(1) + 'K';
    }
    return num.toString();
}

async function getLandingData(): Promise<{ projects: Project[], landingData: LandingData }> {
    try {
        const projectsData = await getPublicProjects();
        const liveProjects = projectsData.filter(p => p.status === 'live');
        
        const totalRaised = projectsData.reduce((sum, p) => sum + (p.raisedAmount || 0), 0);
        const fundedProjectsCount = projectsData.filter(p => p.raisedAmount >= p.targetAmount).length;
        const uniqueCountries = new Set(projectsData.map(p => p.location)).size;

        const landingPageData: LandingData = {
          stats: {
            countries: uniqueCountries,
            investedUSD: formatLargeNumber(totalRaised),
            projectsFunded: fundedProjectsCount,
            totalInvestors: projectsData.reduce((sum, p) => sum + p.investorCount, 0),
          },
          testimonials: [
            {
              name: "Amina Yusuf",
              role: "Infrastructure Deployment, Kenya",
              quote: "The 3JN OS provided a complete strategy and commercial framework. The Prediction agent optimized our model, reducing funding latency to 45 days.",
              imageId: "user-avatar-1"
            },
            {
              name: "David Chen",
              role: "Institutional Capital, Singapore",
              quote: "The intelligence layer provides high-fidelity risk signals. The Personalization agent aligns my portfolio with my recurring strategic objectives.",
              imageId: "user-avatar-2"
            },
          ]
        };

        return { projects: liveProjects, landingData: landingPageData };

      } catch (error) {
          console.error("Failed to fetch landing page data", error);
          return {
              projects: [],
              landingData: {
                  stats: { countries: 0, investedUSD: '0', projectsFunded: 0, totalInvestors: 0 },
                  testimonials: []
              }
          };
      }
}

export default async function LandingPage() {
  const { projects, landingData } = await getLandingData();

  return (
    <LandingPageClient projects={projects} landingData={landingData}>
        <HowItWorks />
        <FeaturedCampaigns projects={projects.slice(0, 3)} />
        <AIWidget />
        <WhyChooseUs />
        
        <section id="learn" className="py-20 md:py-24">
           <div className="container mx-auto px-4 text-center">
              <h2 className="text-3xl md:text-4xl font-bold font-headline">Intelligence Hub</h2>
              <p className="text-muted-foreground max-w-2xl mx-auto mt-2 mb-8">Master the mechanics of our AI decision engine and global investment infrastructure.</p>
              <div className="grid md:grid-cols-3 gap-6">
                <Card className="text-left border-t-4 border-t-primary shadow-sm hover:shadow-md transition-shadow">
                  <CardContent className="p-6">
                    <div className="flex items-center gap-2 mb-2">
                        <Cpu className="h-5 w-5 text-primary" />
                        <h4 className="font-bold text-lg">Agentic Deployment</h4>
                    </div>
                    <p className="text-sm text-muted-foreground mt-2">Deploy equity capital through high-readiness pipelines validated by our multi-agent orchestration layer.</p>
                  </CardContent>
                </Card>
                <Card className="text-left border-t-4 border-t-accent shadow-sm hover:shadow-md transition-shadow">
                  <CardContent className="p-6">
                    <div className="flex items-center gap-2 mb-2">
                        <Network className="h-5 w-5 text-accent" />
                        <h4 className="font-bold text-lg">Automated Revenue</h4>
                    </div>
                    <p className="text-sm text-muted-foreground mt-2">Scale cashflow through royalty infrastructure with real-time revenue tracking and automated distributions.</p>
                  </CardContent>
                </Card>
                <Card className="text-left border-t-4 border-t-blue-500 shadow-sm hover:shadow-md transition-shadow">
                  <CardContent className="p-6">
                    <div className="flex items-center gap-2 mb-2">
                        <ShieldCheck className="h-5 w-5 text-blue-500" />
                        <h4 className="font-bold text-lg">Predictive Diligence</h4>
                    </div>
                    <p className="text-sm text-muted-foreground mt-2">Leverage Prediction and Compliance agents to identify risks before they impact the balance sheet.</p>
                  </CardContent>
                </Card>
              </div>
              <Button asChild variant="link" className="mt-8 text-lg">
                <Link href="/learn">Explore Intelligence Hub <ArrowRight className="ml-2 h-5 w-5" /></Link>
              </Button>
            </div>
        </section>

        <Testimonials testimonials={landingData.testimonials} />
        <JoinTheMovement />
    </LandingPageClient>
  );
}
