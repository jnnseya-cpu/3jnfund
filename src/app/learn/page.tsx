'use client';
import { Suspense } from 'react';
import { CheckCircle, TrendingUp } from 'lucide-react';
import React, { useState, useEffect } from 'react';
import Header from '@/components/header';
import Footer from '@/components/footer';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import dynamic from 'next/dynamic';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useTranslation } from 'react-i18next';
import '@/lib/i18n';
import { useSearchParams } from 'next/navigation';
import { ShieldCheck, Scale, Zap, Landmark } from 'lucide-react';

const ResponsiveContainer = dynamic<any>(() => import('recharts').then(mod => mod.ResponsiveContainer), { ssr: false });
const LineChart = dynamic<any>(() => import('recharts').then(mod => mod.LineChart), { ssr: false });
const Line = dynamic<any>(() => import('recharts').then(mod => mod.Line), { ssr: false });
const XAxis = dynamic<any>(() => import('recharts').then(mod => mod.XAxis), { ssr: false });
const YAxis = dynamic<any>(() => import('recharts').then(mod => mod.YAxis), { ssr: false });
const ChartTooltip = dynamic<any>(() => import('recharts').then(mod => mod.Tooltip), { ssr: false });
const Legend = dynamic<any>(() => import('recharts').then(mod => mod.Legend), { ssr: false });
const CartesianGrid = dynamic<any>(() => import('recharts').then(mod => mod.CartesianGrid), { ssr: false });

const equityVsProfitData = [
  { name: 'Month 1', Equity: 1000, ProfitShare: 1200 },
  { name: 'Month 2', Equity: 1050, ProfitShare: 1250 },
  { name: 'Month 3', Equity: 1100, ProfitShare: 1300 },
  { name: 'Month 4', Equity: 1200, ProfitShare: 1350 },
  { name: 'Month 5', Equity: 1300, ProfitShare: 1400 },
  { name: 'Month 6', Equity: 1400, ProfitShare: 1450 },
];

function LearnItPageContent() {
  const { t } = useTranslation();
  const searchParams = useSearchParams();
  const tab = searchParams.get('tab') || 'overview';
  const [activeTab, setActiveTab] = useState(tab);

  useEffect(() => {
    setActiveTab(tab);
  }, [tab]);

  return (
    <div className="flex flex-col min-h-screen bg-background">
      <Header />
      <main className="flex-grow">
        <section className="py-20 md:py-32 bg-[#020617] text-white text-center">
          <div className="container mx-auto px-4">
            <h1 className="text-5xl md:text-7xl font-black font-headline uppercase tracking-tighter">
              The Intelligence Hub
            </h1>
            <p className="text-white/50 font-bold uppercase tracking-widest text-xs mt-4">
              Mastering the 3JN Smart Founder Protection Model™
            </p>
          </div>
        </section>

        <section className="py-12 md:py-16">
          <div className="container mx-auto px-4">
            <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
              <TabsList className="bg-secondary/50 h-14 p-1 rounded-none border-b border-primary/10 w-full justify-start overflow-x-auto gap-4">
                  <TabsTrigger value="overview" className="rounded-none data-[state=active]:bg-primary data-[state=active]:text-white font-black text-[10px] uppercase tracking-widest h-full px-6">OS Architecture</TabsTrigger>
                  <TabsTrigger value="protection" className="rounded-none data-[state=active]:bg-primary data-[state=active]:text-white font-black text-[10px] uppercase tracking-widest h-full px-6">Founder Protection</TabsTrigger>
                  <TabsTrigger value="for-investors" className="rounded-none data-[state=active]:bg-primary data-[state=active]:text-white font-black text-[10px] uppercase tracking-widest h-full px-6">Yield Classes</TabsTrigger>
                  <TabsTrigger value="how-it-works" className="rounded-none data-[state=active]:bg-primary data-[state=active]:text-white font-black text-[10px] uppercase tracking-widest h-full px-6">Execution Flow</TabsTrigger>
                  <TabsTrigger value="faq" className="rounded-none data-[state=active]:bg-primary data-[state=active]:text-white font-black text-[10px] uppercase tracking-widest h-full px-6">Intelligence FAQ</TabsTrigger>
              </TabsList>

              <TabsContent value="overview" className="mt-10">
                <Card className="rounded-none border-none shadow-none bg-transparent">
                  <CardHeader className="px-0"><CardTitle className="text-3xl font-black uppercase tracking-tighter">Infrastructure Overview</CardTitle></CardHeader>
                  <CardContent className="px-0 prose max-w-none font-medium leading-loose text-foreground/80">
                    <p>
                      3JN Fund is a unified intelligence infrastructure co-locating global capital with high-readiness ventures. Our architecture is built on the <span className="font-bold text-primary italic">Sovereign Capital Framework</span>, ensuring that investment does not lead to operational displacement.
                    </p>
                    <div className="grid md:grid-cols-2 gap-8 mt-10 not-prose">
                        <Card className="rounded-none border-primary/10 bg-white p-8"><h4 className="text-sm font-black uppercase tracking-widest text-primary mb-4 flex items-center gap-2"><Scale size={16}/> Fractional SPV Node</h4><p className="text-xs font-bold leading-relaxed text-muted-foreground uppercase">Investors participate via SPV structures, simplifying governance and protecting the primary operating entity from cap-table chaos.</p></Card>
                        <Card className="rounded-none border-primary/10 bg-white p-8"><h4 className="text-sm font-black uppercase tracking-widest text-primary mb-4 flex items-center gap-2"><ShieldCheck size={16}/> Decision Intelligence</h4><p className="text-xs font-bold leading-relaxed text-muted-foreground uppercase">Every asset node is validated through the SIRR protocol (Situation, Insight, Risk, Recommendation) to ensure 100% commercial transparency.</p></Card>
                    </div>
                  </CardContent>
                </Card>
              </TabsContent>

              <TabsContent value="protection" className="mt-10">
                 <Card className="rounded-none border-2 border-primary bg-white shadow-2xl p-10">
                    <CardHeader className="px-0 pt-0"><CardTitle className="text-3xl font-black uppercase tracking-tighter text-primary">Smart Founder Protection Model™</CardTitle></CardHeader>
                    <CardContent className="px-0 space-y-10">
                        <p className="text-lg font-bold leading-relaxed">We solved the biggest problem in crowdfunding: <span className="underline decoration-primary decoration-2 underline-offset-4">Founder Displacement</span>.</p>
                        <div className="grid md:grid-cols-3 gap-6">
                            <div className="p-6 bg-slate-50 border-l-4 border-l-primary">
                                <h5 className="text-[10px] font-black uppercase tracking-widest opacity-40 mb-2">Rule 1</h5>
                                <p className="text-sm font-black">51% Founder Retained Ownership (Minimum)</p>
                            </div>
                            <div className="p-6 bg-slate-50 border-l-4 border-l-primary">
                                <h5 className="text-[10px] font-black uppercase tracking-widest opacity-40 mb-2">Rule 2</h5>
                                <p className="text-sm font-black">49% Investor Collective Maximum</p>
                            </div>
                            <div className="p-6 bg-slate-50 border-l-4 border-l-primary">
                                <h5 className="text-[10px] font-black uppercase tracking-widest opacity-40 mb-2">Rule 3</h5>
                                <p className="text-sm font-black">15% Single Investor Cap Node</p>
                            </div>
                        </div>
                        <div className="bg-primary text-white p-8 space-y-4">
                            <h4 className="text-xs font-black uppercase tracking-[0.2em] flex items-center gap-2"><Zap /> Why this matters</h4>
                            <p className="text-sm font-medium leading-loose uppercase tracking-tight">This structure prevents majority takeovers, reduces platform-wide instability, and ensures project founders remain 100% motivated for execution while investors receive 100% of the capital growth they fund.</p>
                        </div>
                    </CardContent>
                 </Card>
              </TabsContent>

              <TabsContent value="for-investors" className="mt-10">
                <Card className="rounded-none border-none shadow-none bg-transparent">
                  <CardHeader className="px-0"><CardTitle className="text-3xl font-black uppercase tracking-tighter">Yield Classes & Asset Nodes</CardTitle></CardHeader>
                  <CardContent className="px-0 grid md:grid-cols-2 gap-12">
                     <div className="prose max-w-none font-medium leading-loose text-foreground/80">
                        <h3 className="text-xl font-black uppercase tracking-tight">Hybrid ROI Engine</h3>
                        <p>Our OS allows for dual-layer capitalization, combining long-term equity growth with accelerated revenue share.</p>
                        <ul className="space-y-4 list-none pl-0">
                            <li className="flex items-start gap-3"><CheckCircle className="text-primary mt-1 shrink-0" size={18}/> <div><strong>Equity Alpha:</strong> Ownership units in the project SPV. Value trends with asset valuation velocity.</div></li>
                            <li className="flex items-start gap-3"><CheckCircle className="text-primary mt-1 shrink-0" size={18}/> <div><strong>Royalty Yield:</strong> Recurring cashflow nodes based on actual revenue telemetry ingested by the OS.</div></li>
                        </ul>
                    </div>
                    <div className="h-80 w-full bg-white p-6 shadow-2xl border border-primary/5">
                       <h4 className="text-center font-black text-[10px] uppercase tracking-widest mb-6 opacity-40">Predictive Yield Comparison</h4>
                      <ResponsiveContainer width="100%" height="100%">
                        <LineChart data={equityVsProfitData}>
                           <CartesianGrid vertical={false} strokeDasharray="3 3" opacity={0.1} />
                          <XAxis dataKey="name" fontSize={10} axisLine={false} tickLine={false} tick={{fontWeight: 'bold'}}/>
                          <YAxis fontSize={10} axisLine={false} tickLine={false} tick={{fontWeight: 'bold'}} tickFormatter={(v: number) => `£${v}`} />
                          <ChartTooltip />
                          <Legend iconType="rect" wrapperStyle={{fontSize: '10px', fontWeight: 'black', textTransform: 'uppercase'}} />
                          <Line type="monotone" dataKey="Equity" stroke="hsl(var(--primary))" strokeWidth={3} dot={false} />
                          <Line type="monotone" dataKey="ProfitShare" stroke="hsl(var(--accent))" strokeWidth={3} dot={false} />
                        </LineChart>
                      </ResponsiveContainer>
                    </div>
                  </CardContent>
                </Card>
              </TabsContent>
              
              <TabsContent value="how-it-works" className="mt-10">
                <div className="grid md:grid-cols-3 gap-8">
                    {[
                        { step: "01", icon: Zap, label: "Initialization", desc: "Founder sets dilution ceiling and capital objective. AI generates technical annex." },
                        { step: "02", icon: Landmark, label: "Compliance Run", desc: "Mandatory KYC/AML for all nodes. System validates cap-table integrity." },
                        { step: "03", icon: TrendingUp, label: "Yield Velocity", desc: "Capital is ingested. Operational telemetry feeds the ROI engine automatically." }
                    ].map((node, i) => (
                        <Card key={i} className="rounded-none border-primary/10 p-10 bg-white group hover:border-primary/40 transition-colors">
                            <div className="flex justify-between items-start mb-6">
                                <span className="text-4xl font-black text-primary opacity-20 group-hover:opacity-100 transition-opacity">{node.step}</span>
                                <node.icon className="text-primary" size={24} />
                            </div>
                            <h4 className="text-lg font-black uppercase tracking-tight mb-2">{node.label}</h4>
                            <p className="text-xs font-bold leading-relaxed text-muted-foreground uppercase">{node.desc}</p>
                        </Card>
                    ))}
                </div>
              </TabsContent>
            </Tabs>
          </div>
        </section>
      </main>
      <Footer />
    </div>
  );
}


export default function LearnItPage() {
  return (
    <Suspense>
      <LearnItPageContent />
    </Suspense>
  );
}
