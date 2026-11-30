'use client';

import Header from "@/components/header";
import Footer from "@/components/footer";
import { useEffect, useState } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Database, ShieldCheck, Lock } from "lucide-react";

/**
 * @fileOverview Data Memory & Strategic Intelligence Policy.
 * Redefined for the Intelligence OS institutional standard.
 */

export default function PrivacyPolicyPage() {
  const [lastUpdated, setLastUpdated] = useState('');

  useEffect(() => {
    setLastUpdated(new Date().toLocaleDateString());
  }, []);

  return (
    <div className="flex flex-col min-h-screen bg-[#F8FAFC]">
      <Header />
      <main className="flex-grow container mx-auto px-4 py-20">
        <div className="max-w-4xl mx-auto prose max-w-none">
          <div className="text-center mb-16 space-y-4">
             <h1 className="text-5xl font-black font-headline uppercase tracking-tighter text-primary !mb-0">Data Memory Protocol</h1>
             <p className="text-muted-foreground font-bold uppercase tracking-widest text-xs opacity-60">Zero-Trust Intelligence Standard | Last Ingest: {lastUpdated || '...'}</p>
          </div>

          <div className="grid md:grid-cols-3 gap-6 mb-16 not-prose">
              {[
                  { icon: Database, label: "Stratified Memory", desc: "User, Workspace, Process, and Intelligence memory levels." },
                  { icon: Lock, label: "E2EE Envelope", desc: "Mandatory client-side AES-GCM encryption node." },
                  { icon: ShieldCheck, label: "Forensic Audit", desc: "Immutable write-only system ledger logs every command." }
              ].map((node, i) => (
                  <Card key={i} className="rounded-none border-primary/10 bg-white shadow-lg">
                      <CardContent className="p-6 space-y-4">
                          <node.icon className="h-6 w-6 text-primary" />
                          <h4 className="text-[10px] font-black uppercase tracking-[0.2em]">{node.label}</h4>
                          <p className="text-xs font-medium text-muted-foreground">{node.desc}</p>
                      </CardContent>
                  </Card>
              ))}
          </div>

          <h2 className="text-2xl font-black uppercase tracking-tighter border-b-2 border-primary/10 pb-4">1. The Intelligence Memory Standard</h2>
          <p className="font-medium text-foreground/80 leading-loose">
            3JN Fund processes data not as a static record, but as a <span className="font-bold text-primary italic">Strategic Asset</span>. By utilizing the Intelligence Operating System, you acknowledge that your activity contributes to four specialized memory nodes:
          </p>
          <ul className="space-y-4 font-medium">
            <li><strong>User Memory:</strong> Decision styles and capital objectives are cached locally to refine agentic personalization.</li>
            <li><strong>Workspace Memory:</strong> Technical annexes and commercial assumptions are isolated within your secure node.</li>
            <li><strong>Process Memory:</strong> Workflow telemetry is analyzed to predict and eliminate capital deployment latency.</li>
            <li><strong>Intelligence Memory:</strong> De-identified global signals are used by the Prediction Agent to improve platform-wide alpha yields.</li>
          </ul>

          <h2 className="text-2xl font-black uppercase tracking-tighter border-b-2 border-primary/10 pb-4 mt-12">2. End-to-End Encryption (E2EE)</h2>
          <p className="font-medium text-foreground/80 leading-loose">
            The OS implements a **Zero-Trust Data Envelope**. Sensitive nodes—including bank documents, identity records, and private scenarios—are encrypted at the browser level before network transit. Keys are mathematically derived from your session node and are never ingested by our server infrastructure.
          </p>

          <h2 className="text-2xl font-black uppercase tracking-tighter border-b-2 border-primary/10 pb-4 mt-12">3. Automated Processing & Agents</h2>
          <p className="font-medium text-foreground/80 leading-loose">
            Specialized agents (Compliance, Strategy, Commercial) automatically process data nodes to generate:
          </p>
          <ul className="space-y-2 font-medium">
            <li>Predictive Risk Scores (SIRR Protocol).</li>
            <li>Automated KYC/AML verification runs.</li>
            <li>Dynamic Commercial Appraisal (ACU Multipliers).</li>
          </ul>

          <h2 className="text-2xl font-black uppercase tracking-tighter border-b-2 border-primary/10 pb-4 mt-12">4. Forensic Audit Trail</h2>
          <p className="font-medium text-foreground/80 leading-loose">
            Every operational command is etched into an **Immutable System Ledger**. This record is permanent and non-deletable, providing an institutional-grade forensic trail for all capital stakeholders.
          </p>

          <div className="mt-20 p-10 bg-[#020617] text-white rounded-none border-l-8 border-primary">
              <h4 className="text-xs font-black uppercase tracking-[0.3em] text-primary mb-4">Contact Intelligence</h4>
              <p className="text-xs font-medium opacity-60 leading-relaxed max-w-2xl uppercase">
                  Data memory queries must be addressed to the Intelligence Infrastructure Root. For strategic inquiries, contact: <a href="mailto:info@3jncrowdfunding.com" className="text-primary hover:underline">info@3jncrowdfunding.com</a>.
              </p>
          </div>
        </div>
      </main>
      <Footer />
    </div>
  );
}
