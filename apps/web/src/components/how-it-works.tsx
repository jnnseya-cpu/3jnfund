'use client';

import { FilePen, Search, Lightbulb, TrendingUp, Handshake, HandCoins, User, CheckSquare, Zap, Bot, ShieldCheck, Target, Network } from "lucide-react";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";

/**
 * @fileOverview High-Contrast Operational Workflow Node V46.
 * Optimized for the 3JN Sovereign Deployment Cycle protocol.
 */

const ownerSteps = [
    { 
        icon: <FilePen className="h-8 w-8" />, 
        title: "1. Create technical", 
        description: "Build your project asset with our multi-step deployer.",
        tooltip: "Our wizard helps you define your project, terms, and technical annex."
    },
    { 
        icon: <Target className="h-8 w-8" />, 
        title: "2. Assign architecture", 
        description: "Select the capital alignment model (Equity or Royalty) for your asset.",
        tooltip: "Decide whether to offer shares or a percentage of future revenue."
    },
    { 
        icon: <Bot className="h-8 w-8" />, 
        title: "3. Agentic optimization", 
        description: "The AI validates and scores your campaign for readiness.",
        tooltip: "AI-powered validation ensures campaign competitiveness and trust signals."
    },
    { 
        icon: <Network className="h-8 w-8" />, 
        title: "4. Capital Submission", 
        description: "Go live to our global network and track capitalization velocity.",
        tooltip: "Receive funds and manage investor analytics through your command centre."
    },
];

const investorSteps = [
    { 
        icon: <Search className="h-8 w-8" />, 
        title: "1. Discover verified", 
        description: "Access curated asset pre-vetted by the Compliance Agent.",
        tooltip: "Our platform provides high-fidelity analytics for every project."
    },
    { 
        icon: <User className="h-8 w-8" />, 
        title: "2. Set capital parameters", 
        description: "Choose your position size and preferred yield class.",
        tooltip: "Invest based on your specific risk appetite and ROI objectives."
    },
    { 
        icon: <Zap className="h-8 w-8" />, 
        title: "3. Agentic matching", 
        description: "Get personalized suggestions based on your Memory.",
        tooltip: "Our AI aligns your goals with high-probability opportunities."
    },
    { 
        icon: <TrendingUp className="h-8 w-8" />, 
        title: "4. Yield analytics", 
        description: "Monitor ROI and receive automated payouts to your bank.",
        tooltip: "All distributions are tracked on your immutable digital ledger."
    },
];

export function HowItWorks() {
    return (
        <section className="py-24 md:py-32 bg-card dark:bg-slate-950">
            <TooltipProvider>
                <div className="container mx-auto px-6">
                    <div className="text-center mb-20 space-y-4">
                        <h2 className="text-5xl md:text-6xl font-bold font-headline text-primary">Deployment Cycle</h2>
                        <p className="text-foreground max-w-2xl mx-auto font-bold text-xs opacity-60">A high-velocity process for capital alignment.</p>
                    </div>
                    <div className="grid md:grid-cols-2 gap-24">
                        <div>
                            <h3 className="text-xs font-bold mb-16 text-center text-primary bg-primary/5 py-3 border-b-2 border-primary/20">Infrastructure Owners</h3>
                            <div className="space-y-16">
                                {ownerSteps.map((step) => (
                                    <Tooltip key={step.title}>
                                        <TooltipTrigger asChild>
                                            <div className="flex items-start gap-8 transition-all duration-300 hover:translate-x-3 group">
                                                <div className="bg-primary text-primary-foreground p-5 shadow-2xl group-hover:scale-110 transition-transform">{step.icon}</div>
                                                <div className="space-y-2">
                                                    <h4 className="font-bold text-sm text-foreground">{step.title}</h4>
                                                    <p className="text-muted-foreground text-xs font-bold leading-loose opacity-70">{step.description}</p>
                                                </div>
                                            </div>
                                        </TooltipTrigger>
                                        <TooltipContent className="border-none bg-slate-950 text-white p-4 text-xs font-bold">
                                            <p>{step.tooltip}</p>
                                        </TooltipContent>
                                    </Tooltip>
                                ))}
                            </div>
                        </div>
                        <div>
                            <h3 className="text-xs font-bold mb-16 text-center text-accent bg-accent/5 py-3 border-b-2 border-accent/20">Capital (Investors)</h3>
                            <div className="space-y-16">
                                {investorSteps.map((step) => (
                                     <Tooltip key={step.title}>
                                        <TooltipTrigger asChild>
                                            <div className="flex items-start gap-8 transition-all duration-300 hover:translate-x-3 group">
                                                <div className="bg-[#020617] text-white p-5 shadow-2xl group-hover:scale-110 transition-transform">{step.icon}</div>
                                                <div className="space-y-2">
                                                    <h4 className="font-bold text-sm text-foreground">{step.title}</h4>
                                                    <p className="text-muted-foreground text-xs font-bold leading-loose opacity-70">{step.description}</p>
                                                </div>
                                            </div>
                                        </TooltipTrigger>
                                        <TooltipContent className="border-none bg-slate-950 text-white p-4 text-xs font-bold">
                                            <p>{step.tooltip}</p>
                                        </TooltipContent>
                                    </Tooltip>
                                ))}
                            </div>
                        </div>
                    </div>
                </div>
            </TooltipProvider>
        </section>
    );
}
