'use client';

import { ShieldCheck } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useT } from '@/lib/i18n';
import { KycReview } from '@/components/kyc-review';
import { ProjectReview } from '@/components/project-review';

/**
 * Human review desk: submitted raises (with their AI risk assessment and listing review) and identity checks.
 * Nothing here runs a paid AI call on its own; the AI results shown are the ones already recorded.
 */
export default function ApprovalsPage() {
  const t = useT();
  return (
    <div className="space-y-10">
      <CardHeader className="p-0">
        <div className="mb-2 flex items-center gap-3">
          <ShieldCheck className="h-5 w-5 text-primary" />
          <span className="text-xs font-bold text-primary">{t('Human review queue')}</span>
        </div>
        <CardTitle className="text-4xl font-bold">{t('Reviews')}</CardTitle>
      </CardHeader>

      <Card className="border-primary/10 shadow-2xl">
        <CardContent className="p-0">
          <Tabs defaultValue="campaigns">
            <TabsList className="h-14 w-full justify-start gap-8 border-b border-primary/10 bg-secondary/50 p-1 px-6">
              <TabsTrigger value="campaigns" className="h-full px-8 text-xs font-bold data-[state=active]:bg-primary data-[state=active]:text-primary-foreground">{t('Projects')}</TabsTrigger>
              <TabsTrigger value="kyc" className="h-full px-8 text-xs font-bold data-[state=active]:bg-primary data-[state=active]:text-primary-foreground">{t('Identity')}</TabsTrigger>
            </TabsList>
            <TabsContent value="campaigns" className="p-6">
              <ProjectReview />
            </TabsContent>
            <TabsContent value="kyc" className="p-6">
              <KycReview />
            </TabsContent>
          </Tabs>
        </CardContent>
      </Card>
    </div>
  );
}
