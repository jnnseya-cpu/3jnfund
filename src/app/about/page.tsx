import Header from "@/components/header";
import Footer from "@/components/footer";
import { MissionStatement } from "@/components/mission-statement";
import { TeamSection } from "@/components/team-section";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Brain, Cpu, Database, Network, ShieldCheck, Zap } from "lucide-react";

/**
 * @fileOverview Institutional OS Identity Page V46.
 * Redefined as the Intelligence Infrastructure Operating System.
 */

export default function AboutPage() {
  return (
    <div className="flex flex-col min-h-screen bg-background">
      <Header />
      <main className="flex-grow">
        <section className="py-24 md:py-40 bg-[#020617] text-white relative overflow-hidden">
          <div className="scanning-line absolute inset-0 opacity-10 pointer-events-none"></div>
          <div className="container mx-auto px-6 text-center relative z-10 space-y-6">
            <h1 className="text-6xl md:text-8xl font-black font-headline uppercase tracking-tighter leading-none">
              The Intelligence Layer <br /><span className="text-primary">for Global Innovation</span>
            </h1>
            <p className="text-lg md:text-2xl text-white/60 font-bold uppercase tracking-widest max-w-4xl mx-auto leading-relaxed">
              3JN Fund is the live intelligence infrastructure operating system designed to bridge the gap between capital and visionary projects through agentic AI and predictive diligence.
            </p>
          </div>
        </section>

        <section className="py-24 md:py-32 bg-white">
            <div className="container mx-auto px-6">
                <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-8">
                    {[
                        { icon: Brain, title: "Central Brain", desc: "Acting as the live decision engine for every user action and business process node." },
                        { icon: Cpu, title: "Agentic Execution", desc: "Specialized AI agents orchestrating strategy, workflow, and compliance protocols." },
                        { icon: Database, title: "Stratified Memory", desc: "Maintaining User, Workspace, Process, and Intelligence memory levels." },
                        { icon: Network, title: "Live Infrastructure", desc: "A connected ecosystem that replaces fragmented tools with unified intelligence OS." }
                    ].map((item, i) => (
                        <Card key={i} className="rounded-none border-primary/10 hover:border-primary/40 shadow-xl transition-all group">
                            <CardHeader className="bg-secondary/10 border-b">
                                <item.icon className="h-10 w-10 text-primary mb-2 group-hover:scale-110 transition-transform" />
                                <CardTitle className="text-base font-black uppercase tracking-tighter">{item.title}</CardTitle>
                            </CardHeader>
                            <CardContent className="pt-6">
                                <p className="text-xs font-bold text-muted-foreground leading-relaxed uppercase tracking-tight">{item.desc}</p>
                            </CardContent>
                        </Card>
                    ))}
                </div>
            </div>
        </section>

        <section className="py-24 bg-[#020617] text-white">
            <div className="container mx-auto px-6 flex flex-col md:flex-row items-center gap-20">
                <div className="flex-1 space-y-8">
                    <div className="inline-flex items-center gap-3 px-3 py-1 bg-primary text-white font-black text-[10px] uppercase tracking-[0.2em]">Sovereign Goal: 100% SUCCESS</div>
                    <h2 className="text-4xl md:text-5xl font-black uppercase tracking-tighter leading-tight">Capitalization without displacement.</h2>
                    <p className="text-base font-medium opacity-60 leading-loose uppercase tracking-tight">
                        We developed the 3JN Smart Founder Protection Model™ to solve the existential threat of crowdfunding: founder dilution. Our OS ensures you raise the capital node you need while retaining the 51% control node required for execution.
                    </p>
                    <div className="grid grid-cols-2 gap-8 pt-8">
                        <div className="space-y-2"><p className="text-3xl font-black text-primary">51%</p><p className="text-[10px] font-black uppercase tracking-widest opacity-40">Founder Guard</p></div>
                        <div className="space-y-2"><p className="text-3xl font-black text-primary">49%</p><p className="text-[10px] font-black uppercase tracking-widest opacity-40">Investor Ceiling</p></div>
                    </div>
                </div>
                <div className="flex-1 relative aspect-square w-full max-w-md bg-primary/10 border-2 border-primary/20 flex items-center justify-center overflow-hidden">
                    <div className="scanning-line absolute inset-0 opacity-20 pointer-events-none"></div>
                    <ShieldCheck className="w-48 h-48 text-primary opacity-20" />
                </div>
            </div>
        </section>

        <MissionStatement />
        
        <TeamSection />

      </main>
      <Footer />
    </div>
  );
}
