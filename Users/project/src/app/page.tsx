
import React from "react";
import { AIWidget } from "@/components/ai-widget";
import { FeaturedCampaigns } from "@/components/featured-campaigns";
import { HowItWorks } from "@/components/how-it-works";
import { JoinTheMovement } from "@/components/join-the-movement";
import { Testimonials } from "@/components/testimonials";
import Header from "@/components/header";
import Footer from "@/components/footer";
import { Button } from "@/components/ui/button";
import Link from "next/link";
import { Chatbot } from "@/components/chatbot";
import { WhyChooseUs } from "@/components/why-choose-us";
import { Card, CardContent } from "@/components/ui/card";
import { ArrowRight } from "lucide-react";
import type { Project } from "@/lib/types";
import { getPublicProjects } from "@/lib/api-frontend-services";
import { LandingPageClient } from "@/components/landing-page-client";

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
              role: "Project Owner, Kenya",
              quote: "3JN Fund didn't just provide capital; their AI tools helped us refine our financial model and pitch, which was invaluable. We secured funding in just 45 days!",
              imageId: "user-avatar-1"
            },
            {
              name: "David Chen",
              role: "Investor, Singapore",
              quote: "As an investor, the platform's transparency and AI-driven risk scores give me the confidence to back projects I believe in. The portfolio management tools are top-notch.",
              imageId: "user-avatar-2"
            },
          ]
        };

        return { projects: liveProjects, landingData: landingPageData };

      } catch (error) {
          console.error("Failed to fetch landing page data", error);
          // Return empty/default data on error
          return {
              projects: [],
              landingData: {
                  stats: { countries: 0, investedUSD: '0', projectsFunded: 0, totalInvestors: 0 },
                  testimonials: []
              }
          };
      }
}

// --- Main Server Component ---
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
              <h2 className="text-3xl md:text-4xl font-bold font-headline">Learn It</h2>
              <p className="text-muted-foreground max-w-2xl mx-auto mt-2 mb-8">Understand the fundamentals of crowdfunding and our unique investment models.</p>
              <div className="grid md:grid-cols-3 gap-6">
                <Card className="text-left">
                  <CardContent className="p-6">
                    <h4 className="font-bold text-lg mb-2">Equity Investing</h4>
                    <p className="text-sm text-muted-foreground mt-2">Become a shareholder in promising startups and share in their long-term success.</p>
                  </CardContent>
                </Card>
                <Card className="text-left">
                  <CardContent className="p-6">
                    <h4 className="font-bold text-lg mb-2">Profit / Revenue Share</h4>
                    <p className="text-sm text-muted-foreground mt-2">Earn passive income as projects generate revenue, with returns paid out periodically.</p>
                  </CardContent>
                </Card>
                <Card className="text-left">
                  <CardContent className="p-6">
                    <h4 className="font-bold text-lg mb-2">AI-Powered Insights</h4>
                    <p className="text-sm text-muted-foreground mt-2">Leverage our AI for financial forecasts, risk analysis, and readiness scores.</p>
                  </CardContent>
                </Card>
              </div>
              <Button asChild variant="link" className="mt-8 text-lg">
                <Link href="/learn">Explore Learn It Hub <ArrowRight className="ml-2 h-5 w-5" /></Link>
              </Button>
            </div>
        </section>
        <Testimonials testimonials={landingData.testimonials} />
        <JoinTheMovement />
    </LandingPageClient>
  );
}
