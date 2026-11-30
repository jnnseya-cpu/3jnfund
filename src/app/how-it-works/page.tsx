import Header from "@/components/header";
import Footer from "@/components/footer";
import { HowItWorks } from "@/components/how-it-works";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Bot, CheckCircle2, Zap, ShieldCheck } from "lucide-react";

/**
 * @fileOverview Agentic Workflow Page V46.
 * Institutional positioning of the high-velocity capital process.
 */

export default function HowItWorksPage() {
  return (
    <div className="flex flex-col min-h-screen bg-background">
      <Header />
      <main className="flex-grow">
        <section className="py-24 md:py-40 bg-[#020617] text-white text-center relative overflow-hidden">
          <div className="scanning-line absolute inset-0 opacity-10 pointer-events-none"></div>
          <div className="container mx-auto px-6 relative z-10 space-y-6">
            <h1 className="text-6xl md:text-8xl font-black font-headline uppercase tracking-tighter leading-none">Agentic Workflow</h1>
            <p className="text-lg md:text-xl text-primary font-black uppercase tracking-[0.3em] max-w-3xl mx-auto">
              A high-velocity, intelligence-driven process that automates the transition from capital to operational outcome.
            </p>
          </div>
        </section>

        <section className="py-24 md:py-32 bg-white">
            <div className="container mx-auto px-6">
                <div className="grid md:grid-cols-3 gap-12 mb-20">
                    {[
                        { icon: Zap, title: "Faster", desc: "AI-driven drafting and validation reduces funding latency by up to 60%." },
                        { icon: Bot, title: "Smarter", desc: "Predictive agents identify risks before they reach the compliance queue." },
                        { icon: CheckCircle2, title: "Automated", desc: "Every successful run triggers automated legal and marketing deployment." }
                    ].map((item, i) => (
                        <Card key={i} className="rounded-none border-primary/10 p-10 flex flex-col items-center text-center shadow-xl hover:translate-y-[-5px] transition-transform">
                            <div className="bg-primary text-white p-5 mb-8 shadow-xl">
                                <item.icon className="h-8 w-8" />
                            </div>
                            <h3 className="font-black text-2xl uppercase tracking-tighter mb-4">{item.title}</h3>
                            <p className="text-sm font-bold text-muted-foreground leading-relaxed uppercase tracking-tight">{item.desc}</p>
                        </Card>
                    ))}
                </div>
            </div>
        </section>
        
        <HowItWorks />

        <section className="py-24 bg-secondary/20 border-y border-primary/10">
            <div className="container mx-auto px-6 text-center max-w-4xl space-y-8">
                <ShieldCheck className="h-12 w-12 text-primary mx-auto opacity-40" />
                <h2 className="text-3xl font-black uppercase tracking-tighter">Compliance-First Architecture</h2>
                <p className="text-base font-bold leading-loose uppercase tracking-tight opacity-60">
                    Every node in the 3JN agentic workflow is monitored by the institutional Compliance Agent, ensuring 100% adherence to jurisdictional capital standards before fund disbursement.
                </p>
            </div>
        </section>
      </main>
      <Footer />
    </div>
  );
}
