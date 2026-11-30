
'use client';

import { CardFooter } from '@/components/ui/card';
import Image from 'next/image';
import Link from 'next/link';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ChevronLeft, MapPin, Users, Tag, Loader2, Zap, Landmark, ShieldCheck, Download, FileText, CheckCircle2, TrendingUp, Info, Scale, PieChart, MessageSquare, Share2 } from 'lucide-react';
import { formatDistanceToNow } from 'date-fns';
import type { Project } from '@/lib/types';
import { useState, useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import { Form, FormControl, FormField, FormItem, FormLabel } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { useToast } from '@/hooks/use-toast';
import { Label } from '@/components/ui/label';
import { useAuth } from '@/lib/auth';
import { getPlaceholderImage } from '@/lib/assets/placeholder-images';
import { formatCurrency, calculateInvestorCommitmentNode } from '@/lib/utils';
import { AIResponseBlock } from '@/components/ui/ai-response-block';
import { Separator } from '@/components/ui/separator';

function InvestmentCalculator({ project, amount }: { project: Project, amount: number }) {
    const { principal, processingFee, totalCommitment } = calculateInvestorCommitmentNode(amount);
    
    // Calculate ownership based on 49% pool
    const ownershipReceived = (principal / (project.fundingTarget || 1)) * (project.investorEquityPool || 49);

    return (
        <div className="space-y-4 bg-secondary/5 p-6 border-2 border-primary/10 rounded-none">
            <h4 className="text-[10px] font-black uppercase tracking-[0.2em] text-primary flex items-center gap-2"><PieChart size={14}/> ROI Calculation Node</h4>
            <div className="space-y-2">
                <div className="flex justify-between text-xs font-bold uppercase"><span>Commitment</span><span>{formatCurrency(principal)}</span></div>
                <div className="flex justify-between text-xs font-bold uppercase text-muted-foreground"><span>Platform Fee (2%)</span><span>{formatCurrency(processingFee)}</span></div>
                <Separator />
                <div className="flex justify-between text-base font-black"><span>TOTAL PAYABLE</span><span className="text-primary">{formatCurrency(totalCommitment)}</span></div>
            </div>
            <div className="pt-4 grid grid-cols-2 gap-4 border-t border-primary/5">
                <div>
                    <p className="text-[8px] font-black opacity-40 uppercase">Equity Alpha</p>
                    <p className="text-sm font-black text-green-600">+{ownershipReceived.toFixed(2)}%</p>
                </div>
                <div>
                    <p className="text-[8px] font-black opacity-40 uppercase">Profit Rights</p>
                    <p className="text-sm font-black uppercase">SECURED</p>
                </div>
            </div>
        </div>
    );
}

export function ProjectDetailsClient({ project }: { project: Project }) {
  const [timeRemaining, setTimeRemaining] = useState('');
  const [calcAmount, setAmount] = useState(project.minimumInvestmentAmount || 100);
  const projectImage = getPlaceholderImage(project.imageHint || 'asset-node-1');

  useEffect(() => { setTimeRemaining(formatDistanceToNow(new Date(project.endDate), { addSuffix: true })); }, [project.endDate]);

  const percentage = Math.round(((project.raisedAmount || 0) / (project.fundingTarget || 1)) * 100);
  const investorAllocationRemaining = 100 - percentage;

  return (
      <main className="flex-grow py-16 bg-[#F8FAFC]">
        <div className="container mx-auto px-6 space-y-12">
          <div className="flex justify-between items-center">
            <Link href="/explore" className="flex items-center text-[11px] font-black uppercase tracking-[0.3em] text-muted-foreground hover:text-primary transition-all group"><ChevronLeft className="w-4 h-4 mr-1 group-hover:-translate-x-1" /> Discovery Hub</Link>
            <Button variant="outline" size="sm" className="rounded-none font-black text-[9px] uppercase tracking-widest h-8 border-primary/20"><Share2 className="mr-2 h-3 w-3" /> Share node</Button>
          </div>
          
          <div className="grid lg:grid-cols-3 gap-20">
            <div className="lg:col-span-2 space-y-16">
              <header className="space-y-8">
                <div className="relative h-[540px] w-full rounded-none overflow-hidden border-2 border-primary/5 shadow-2xl bg-[#020617]">
                    <Image src={projectImage.imageUrl} alt={project.title} fill className="object-cover opacity-80" />
                    <div className="absolute inset-0 bg-gradient-to-t from-[#020617] via-transparent to-transparent"></div>
                    <div className="absolute top-10 left-10 flex gap-4">
                        <Badge className="bg-primary text-white rounded-none uppercase text-[9px] font-black tracking-[0.3em] h-7 px-4">AI SCORE: {project.aiReadinessScore}/10</Badge>
                        <Badge variant="outline" className="text-white border-white/20 rounded-none uppercase text-[9px] font-black tracking-[0.3em] h-7 px-4">LIVE NODE</Badge>
                    </div>
                    <div className="absolute bottom-10 left-10 right-10">
                        <h1 className="text-6xl font-black text-white leading-[0.85] tracking-tighter uppercase mb-6">{project.title}</h1>
                        <div className="flex items-center gap-4">
                            <div className="h-10 w-10 bg-primary flex items-center justify-center text-white font-black">3JN</div>
                            <p className="text-xs font-bold text-white uppercase tracking-[0.2em]">Validated Infrastructure Node | Founded by {project.ownerName}</p>
                        </div>
                    </div>
                </div>
              </header>

              <Tabs defaultValue="story" className="w-full">
                <TabsList className="bg-white h-16 p-1 rounded-none border-b-2 border-primary/10 w-full justify-start gap-10 px-8 shadow-sm">
                    <TabsTrigger value="story" className="rounded-none data-[state=active]:border-b-4 data-[state=active]:border-primary data-[state=active]:text-primary font-black text-[10px] uppercase tracking-widest h-full px-6">1. Project Story</TabsTrigger>
                    <TabsTrigger value="market" className="rounded-none data-[state=active]:border-b-4 data-[state=active]:border-primary data-[state=active]:text-primary font-black text-[10px] uppercase tracking-widest h-full px-6">2. Market Intelligence</TabsTrigger>
                    <TabsTrigger value="model" className="rounded-none data-[state=active]:border-b-4 data-[state=active]:border-primary data-[state=active]:text-primary font-black text-[10px] uppercase tracking-widest h-full px-6">3. Commercial Model</TabsTrigger>
                    <TabsTrigger value="governance" className="rounded-none data-[state=active]:border-b-4 data-[state=active]:border-primary data-[state=active]:text-primary font-black text-[10px] uppercase tracking-widest h-full px-6">4. Governance</TabsTrigger>
                </TabsList>
                
                <TabsContent value="story" className="mt-12 space-y-12">
                    <section className="space-y-6">
                        <h4 className="text-sm font-black uppercase tracking-tighter text-primary">Founder Narrative</h4>
                        <div className="p-10 bg-white border-2 border-primary/5 shadow-xl font-bold text-lg leading-relaxed uppercase tracking-tight italic">"{project.campaignShortPitch}"</div>
                        <p className="text-base font-bold leading-loose text-foreground/80 uppercase tracking-tight">{project.fullDescription}</p>
                    </section>
                </TabsContent>

                <TabsContent value="market" className="mt-12 space-y-12">
                    <div className="grid md:grid-cols-2 gap-12">
                        <section className="space-y-4">
                            <h4 className="text-xs font-black uppercase tracking-widest text-primary flex items-center gap-2"><TrendingUp size={16}/> Market Opportunity</h4>
                            <p className="text-sm font-bold leading-loose uppercase tracking-tight opacity-70">{[project.category, project.location].filter(Boolean).join(' · ')}</p>
                        </section>
                    </div>
                </TabsContent>
                
                <TabsContent value="model" className="mt-12 space-y-12">
                    <Card className="rounded-none bg-[#020617] text-white p-8">
                        <h4 className="text-[10px] font-black uppercase tracking-[0.3em] text-primary mb-4">Capital Deployment Strategy</h4>
                        <p className="text-sm font-bold leading-loose uppercase tracking-tight opacity-80">{project.useOfFunds}</p>
                    </Card>
                </TabsContent>

                <TabsContent value="governance" className="mt-12 space-y-12">
                    <div className="grid md:grid-cols-3 gap-6">
                        <div className="p-6 bg-slate-50 border-t-4 border-t-primary">
                            <p className="text-[9px] font-black uppercase opacity-40 mb-2">Founder Retention</p>
                            <p className="text-2xl font-black">{project.founderOwnershipRetained || 51}%</p>
                        </div>
                        <div className="p-6 bg-slate-50 border-t-4 border-t-primary">
                            <p className="text-[9px] font-black uppercase opacity-40 mb-2">Investor Pool</p>
                            <p className="text-2xl font-black">{project.investorEquityPool || 49}%</p>
                        </div>
                        <div className="p-6 bg-slate-50 border-t-4 border-t-primary">
                            <p className="text-[9px] font-black uppercase opacity-40 mb-2">Individual Cap</p>
                            <p className="text-2xl font-black">{project.maximumInvestorCap || 15}%</p>
                        </div>
                    </div>
                    <div className="p-8 border-2 border-dashed border-primary/20 flex items-center gap-6">
                        <Scale className="text-primary h-10 w-10 shrink-0" />
                        <p className="text-xs font-bold uppercase leading-relaxed">Sovereignty Guard Active: This asset utilizes the 3JN Smart Founder Protection Model™, ensuring absolute governance stability and founder-control preservation.</p>
                    </div>
                </TabsContent>
              </Tabs>
            </div>

            <div className="lg:col-span-1 space-y-10">
              <Card className="sticky top-28 border-none bg-[#020617] text-white shadow-2xl rounded-none overflow-hidden">
                <div className="scanning-line absolute inset-0 opacity-10 pointer-events-none"></div>
                <CardHeader className="relative z-10 space-y-8 p-10 border-b border-white/5">
                  <div className="space-y-1">
                      <p className="text-[10px] font-black uppercase tracking-[0.5em] text-primary">Ingested Capital</p>
                      <CardTitle className="text-6xl font-black tracking-tighter leading-none">{formatCurrency(project.raisedAmount || 0)}</CardTitle>
                  </div>
                  <div className="space-y-3">
                    <div className="flex justify-between text-[10px] font-black uppercase tracking-widest text-white/40">
                        <span>Node target: {formatCurrency(project.fundingTarget)}</span>
                        <span>{percentage}%</span>
                    </div>
                    <Progress value={percentage} className="h-2.5 rounded-none bg-white/10" indicatorClassName="bg-primary" />
                    <div className="flex justify-between items-center text-[9px] font-black uppercase tracking-widest text-white/30">
                        <span>{project.investorCount} Connected Nodes</span>
                        <span>{timeRemaining}</span>
                    </div>
                  </div>
                </CardHeader>
                <CardContent className="relative z-10 p-10 space-y-8">
                    <div className="space-y-4">
                        <Label className="text-[9px] font-black uppercase tracking-widest opacity-40">Commitment Simulation</Label>
                        <Input 
                            type="number" 
                            className="rounded-none bg-white/5 border-white/10 h-12 font-black text-lg" 
                            value={calcAmount}
                            onChange={(e) => setAmount(Number(e.target.value))}
                        />
                        <InvestmentCalculator project={project} amount={calcAmount} />
                    </div>
                    <Button className="w-full h-14 bg-primary text-white rounded-none font-black uppercase text-xs tracking-widest shadow-xl shadow-primary/20">
                        Authorize Commitment
                    </Button>
                </CardContent>
                <CardFooter className="bg-white/5 p-6 flex flex-col gap-4">
                    <div className="flex justify-between w-full text-[9px] font-black uppercase opacity-40">
                        <span>Investor Allocation Left</span>
                        <span>{investorAllocationRemaining}% Pool</span>
                    </div>
                </CardFooter>
              </Card>
            </div>
          </div>
        </div>
      </main>
  );
}

