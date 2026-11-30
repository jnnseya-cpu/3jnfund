'use client';

import Header from '@/components/header';
import Footer from '@/components/footer';
import { AuthWrapper } from '@/firebase/auth-wrapper';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { User, ShieldCheck, AlertCircle } from 'lucide-react';
import { Alert, AlertTitle, AlertDescription } from '@/components/ui/alert';

export default function KycPage() {
  return (
    <AuthWrapper>
      <div className="flex flex-col min-h-screen bg-background">
        <Header />
        <main className="flex-grow container mx-auto px-4 py-20">
          <div className="max-w-2xl mx-auto space-y-8">
            <div className="text-center space-y-4">
              <h1 className="text-4xl font-black uppercase tracking-tighter">Identity Verification</h1>
              <p className="text-muted-foreground font-bold uppercase text-xs tracking-widest opacity-60">Mandatory Sovereign Capital Guard</p>
            </div>
            
            <Card className="rounded-none border-2 border-primary/10 shadow-2xl">
              <CardHeader className="bg-secondary/10 border-b">
                <CardTitle className="text-xs font-black uppercase tracking-[0.2em] flex items-center gap-2">
                  <ShieldCheck className="text-primary" /> Verification Node
                </CardTitle>
              </CardHeader>
              <CardContent className="p-10 text-center">
                 <div className="p-8 border-2 border-dashed border-primary/10 mb-8 rounded-none">
                    <User className="h-12 w-12 mx-auto text-primary opacity-20 mb-4" />
                    <p className="text-sm font-bold uppercase tracking-tight">Deployment Ready: Awaiting Ingestion</p>
                 </div>
                 <Alert variant="default" className="bg-primary/5 border-primary/20 rounded-none text-left">
                    <AlertCircle className="h-4 w-4 text-primary" />
                    <AlertTitle className="text-[10px] font-black uppercase">Institutional Requirement</AlertTitle>
                    <AlertDescription className="text-[11px] font-bold uppercase leading-relaxed text-muted-foreground">
                      Pass identity verification to enable capital deployment nodes and yield distributions.
                    </AlertDescription>
                 </Alert>
              </CardContent>
            </Card>
          </div>
        </main>
        <Footer />
      </div>
    </AuthWrapper>
  );
}
